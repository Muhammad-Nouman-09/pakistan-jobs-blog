-- Pakistan Jobs Portal — migration 9: fixes from the 2026-12-20 workflow audit.
--   1. A rejected/selected application can no longer be withdrawn (withdrawing freed the unique index and let the
--      candidate re-apply, bypassing the employer's decision).
--   2. A resume's pdf_path must live in its owner's storage folder, and employers can only read a CV file that
--      sits in the applicant's own folder (a forged path could re-expose another user's withdrawn CV).
--   3. An admin publishing directly ("Save and publish") no longer notifies every admin that a job was submitted.

-- 1 ------------------------------------------------------------------------------------------------------------
create or replace function public.withdraw_application(p_app uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.applications;
begin
  select * into a from public.applications where id = p_app for update;
  if not found or a.candidate_id <> auth.uid() then raise exception 'application_not_found' using errcode = 'P0001'; end if;
  if not public.current_profile_ok() then raise exception 'forbidden' using errcode = '42501'; end if;
  if a.status = 'withdrawn' then return; end if;
  if a.status in ('selected', 'rejected') then raise exception 'invalid_status' using errcode = 'P0001'; end if;
  update public.applications set status = 'withdrawn', withdrawn_at = now(), resume_snapshot = jsonb_build_object('redacted', true) where id = p_app;
  insert into public.application_events (application_id, actor_id, from_status, to_status) values (p_app, auth.uid(), a.status, 'withdrawn');
end $$;

-- 2 ------------------------------------------------------------------------------------------------------------
-- NOT VALID: enforced for every new write; existing rows are not re-checked (the read check below covers them).
alter table public.resumes add constraint resumes_pdf_path_owner
  check (pdf_path is null or split_part(pdf_path, '/', 1) = user_id::text) not valid;

create or replace function public.can_read_resume_object(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.applications a
    where a.status <> 'withdrawn'
      and a.resume_snapshot ->> 'pdf_path' = p_name
      and split_part(p_name, '/', 1) = a.candidate_id::text
      and (public.is_admin() or public.company_member_role(a.company_id) in ('owner', 'recruiter'))
  )
$$;

-- 3 ------------------------------------------------------------------------------------------------------------
create or replace function public.submit_job_for_review(p_job uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare j public.jobs; c public.companies;
begin
  select * into j from public.jobs where id = p_job for update;
  if not found then raise exception 'job_not_found' using errcode = 'P0001'; end if;
  if not public.current_profile_ok() or not public.can_recruit(j.company_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if j.status not in ('draft', 'rejected', 'changes_requested') then raise exception 'invalid_status' using errcode = 'P0001'; end if;
  select * into c from public.companies where id = j.company_id;
  if c.verification_status <> 'verified' then raise exception 'company_not_verified' using errcode = 'P0001'; end if;
  if j.category_id is null then raise exception 'category_required' using errcode = 'P0001'; end if;
  if coalesce(btrim(j.city), '') = '' then raise exception 'location_required' using errcode = 'P0001'; end if;
  if j.deadline is null or j.deadline < public.today_pk() then raise exception 'deadline_required' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.job_translations t
                 where t.job_id = j.id and t.locale = j.default_language and char_length(btrim(t.description)) >= 30) then
    raise exception 'content_required' using errcode = 'P0001';
  end if;
  if j.application_method = 'external_url' and j.external_url is null then raise exception 'external_url_required' using errcode = 'P0001'; end if;
  if j.application_method = 'external_email' and j.external_email is null then raise exception 'external_email_required' using errcode = 'P0001'; end if;

  update public.jobs set status = 'pending_review' where id = j.id;
  insert into public.job_reviews (job_id, actor_id, action, from_status, to_status, snapshot)
  values (j.id, auth.uid(), 'submitted', j.status, 'pending_review', public.job_snapshot(j.id));
  if not public.is_admin() then   -- an admin submitting is publishing it themselves; nobody needs to review it
    perform public.notify_admins('job_submitted', jsonb_build_object('job_id', j.id, 'company_id', j.company_id));
  end if;
  perform public.write_audit('job.submitted', 'job', j.id, jsonb_build_object('from', j.status));
end $$;

