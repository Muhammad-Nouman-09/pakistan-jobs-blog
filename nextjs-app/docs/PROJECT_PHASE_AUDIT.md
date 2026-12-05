# Pakistan Jobs Portal — Project Phase Audit

Audit date: 2026-12-05 · Scope: `nextjs-app/` at commit `37e28ef` (login-fix) · Read-only audit (only this report was written).

**Method and limits.** I read `context.md`, `README.md`, `docs/*`, the 8 migrations, RLS policies, auth code, server actions, the public/admin/employer/candidate route tree, i18n files, SEO files and `next.config.ts`. I re-ran typecheck, lint, the full test suite and a production build. I did **not**: connect to the live Supabase project, run the app and click through any role, hit any API, query production data, or create/modify any user or record. Anything needing those is marked **Not tested**. I inspected the code for each phase at feature level, not line by line, so a "Verified" mark means "implemented in code and covered by an automated test", not "seen working in a browser".

---

## A. Executive Summary

| | |
|---|---|
| Total phases | 9 |
| Fully completed (COMPLETE) | **0** |
| Partially completed | **9** |
| Not started | **0** |
| Blocked | **0** (the live-Supabase gap is an unfinished task, not an identified blocker) |
| Overall verified completion | **≈ 55 %** (estimate, see below) |

**Why 0 complete.** The code for all 9 phases exists and is substantial, and the database layer (RLS, workflow functions, constraints) is well tested against an in-process Postgres (PGlite). But no phase can be called complete under the rule "a feature must work, not just look implemented": the Supabase Auth, Storage and PostgREST integration has **never run against a live Supabase project**, and no authenticated page has ever been rendered with real data or covered by a browser test. The project's own `context.md` says the same (§18.1–18.2).

**How the 55 % was derived.** Roughly: database/security/workflow layer ≈ fully verified (counts for most of the weight in phases 1, 2, 3, 5, 6); public pages/SEO/i18n ≈ verified at unit/build level only; authenticated UI, Auth/Storage flows, email, AdSense, deployment ≈ unverified. Credit given = requirements with code **and** automated test evidence, half credit for code-only with a passing build, zero for untested external integration. It is a judgement estimate, not a computed metric.

---

## B. Phase Status Table

| Phase | Name | Status | Verified Features | Missing / Unverified |
|---|---|---|---|---|
| 1 | Foundation and Authentication | PARTIALLY COMPLETE | Next.js 15 + strict TS (tsc 0 errors); 8 migrations apply cleanly in order; RLS enabled on every public table (test); 3 roles; `getUser()`-based session; role gates (`requireRole`/`assertRole`); registration cannot produce admin; suspended accounts blocked; login rate-limited with uniform errors | Supabase Auth flows (confirm email, reset, PKCE callback) never run live; no live DB connection tested; env-admin login path is new, untested and has design concerns (D-1..D-3) |
| 2 | Company Management | PARTIALLY COMPLETE | create/verify/reject/suspend; members; owner/recruiter/viewer enforced in DB; invitations (hashed token, expiry, single-use); ownership transfer; last-owner protection; admin-managed companies (22 DB tests) | Invitation e-mail needs Resend (optional, unconfigured); logo/document uploads (Storage) untested live; UI never rendered with data |
| 3 | Job Management and Approval | PARTIALLY COMPLETE | Draft → pending_review → approved/rejected/changes_requested/expired/archived; employers cannot publish or approve (guard trigger + definer functions + tests); working copy vs published copy; expiry by PKT deadline + cron; 32 DB tests + 10 date tests | Employer/admin job screens never exercised live; `.neq` embed filter flagged by author as likely to need adjustment; cron untested |
| 4 | Public Website and Search | PARTIALLY COMPLETE | Home, job list, detail, companies, blog; filters for category, province, city, type, workplace, sector, min salary; sort latest/deadline/salary/relevance; pagination; expired jobs excluded; v1 layout kept; mobile overflow check done (per context.md) | Search/filter queries never run against real Postgres via PostgREST; Postgres `simple` text config (no stemming); `<img>` lint warnings (LCP); no automated UI/e2e test |
| 5 | Candidate and Resume | PARTIALLY COMPLETE | Profile, resume builder (JSONB), multiple resumes, privacy flag, saved jobs, private bucket with 5 MB + magic-byte checks, signed URLs (validation tests: 28 + RLS tests) | PDF upload/download through real Storage untested; built-resume "PDF" = browser print only; no account-deletion UI |
| 6 | Job Applications | PARTIALLY COMPLETE | `apply_to_job` with resume snapshot, duplicate prevention, withdrawal; status changes; notes; notifications; external click recorded in `job_external_clicks` and never creates an application (tested) (27 DB tests) | Employer applications list select shape (`resume_snapshot->applicant->>full_name`) flagged as risky; application e-mails not sent (in-app only); nothing exercised live |
| 7 | Super Admin Dashboard | PARTIALLY COMPLETE | Overview stats, jobs review/feature, companies, users (suspend/activate), applications (read-only), categories, blog, messages, notifications, reports, settings (general/SEO/AdSense), audit log; no hard-delete of jobs from admin (archive only) | No admin user-detail page; no admin "verify user" beyond e-mail confirmation; no granular admin permissions (single `admin` role); admin screens never rendered with data; AdSense settings untested against real ad rendering |
| 8 | Bilingual and Content | PARTIALLY COMPLETE | `/en` + `/ur`, `lang`/`dir` set per locale, RTL via logical CSS, switcher, per-language job/blog content, dictionaries kept in sync by a test, localized metadata/hreflang, About/Contact/Privacy/Terms, blog CMS | Urdu is AI-drafted, not reviewed by a native speaker; RTL only screenshot-checked on public pages (per context.md, not re-verified); legal pages are generic drafts; no blog-category management UI; no blog content exists |
| 9 | SEO, AdSense, Production Readiness | PARTIALLY COMPLETE | Metadata helpers, canonical, hreflang, sitemap (open jobs only), robots, JSON-LD, OG, `ads.txt` route, `X-Robots-Tag` on private paths, security headers incl. HSTS, `next build` passes, cron configured | Not deployed; no CSP; no error monitoring; no backups; AdSense **approval not obtained** (and not claimed); performance never measured; no Lighthouse/e2e results |

---

## C. Detailed Feature Checklist

Legend: ✅ Verified complete (code + automated test) · 🟡 Partially implemented · ❌ Missing · ⚪ Not tested · 🚫 Blocked

### Phase 1 — Foundation and Authentication
- ✅ Next.js project, TypeScript strict — `tsconfig.json`; `tsc --noEmit` exit 0.
- ⚪ Supabase PostgreSQL connection — `lib/supabase/*`; `.env.local` has Supabase variables, but I did not connect; whether migrations were applied remotely is unknown.
- ✅ Migrations — `supabase/migrations/2026112300000{1..8}`; `tests/db/migrations.test.ts` (apply on empty DB, RLS on every table).
- 🟡 Authentication — `app/[locale]/auth/actions.ts`, `lib/auth/session.ts`; logic reviewed, flows not run live.
- 🟡 Registration/login — code present, rate-limited; live behaviour not tested; admin cannot be created by registration (trigger whitelist; tests in `tests/db/accounts-companies.test.ts`).
- ✅ Role-based access — `requireRole`, `assertRole`, `profiles` role guard; DB tests.
- ✅ Three roles — `profiles.role`.
- ✅ RLS — `20261123000004_rls_policies.sql`, tested per role on PGlite with an *emulated* `auth` schema.
- 🟡 Protected routes/APIs — `middleware.ts` only refreshes the session and sets noindex; real protection is per-page `requireRole`. `/api/cron/expire-jobs` uses `CRON_SECRET`; `/api/session` not examined in depth.

### Phase 2 — Company Management
- ✅ Create/profile/edit — `create_company`, `app/[locale]/employer/companies/*`; DB tests.
- ✅ Members, multi-user companies, Owner/Recruiter/Viewer — `company_members`, `can_manage_company`, `can_recruit`, `set_member_role`, `remove_member`; tests (viewers cannot edit, recruiters cannot touch ownership).
- ✅ Invitations — `create_company_invitation`, `accept_company_invitation`, tests.
- 🟡 Invitation delivery — e-mail via Resend optional; fallback shows link to owner.
- ✅ Platform-managed companies — `admin_create_company`, `admin_add_member`.
- ⚪ Logo/verification document upload — Storage migration `…05_storage.sql` tested only via PGlite stub.

### Phase 3 — Job Management and Approval
- ✅ Submit/create/edit — `save_job` (`…07`), `submit_job_for_review`; `tests/db/jobs.test.ts`.
- ✅ Categories/locations — `job_categories` + seed `…06`; city/province on jobs.
- ✅ Statuses — enum `draft, pending_review, approved, rejected, changes_requested, expired, archived`.
- ✅ **Critical requirement met in DB:** employers cannot publish or approve — `jobs_guard` trigger, `review_job` admin check, `jobs_insert` policy forces `status='draft'`; tests in `jobs.test.ts`.
- ✅ Admin review/approve/reject/archive — `review_job`, `archive_job`, `restore_job`.
- ✅ Employers manage own jobs; policy `jobs_delete` lets recruiters hard-delete only draft/rejected/changes_requested/archived jobs of **their own company** (never approved/pending). Admin UI offers archive, not delete.
- ✅ Expiry/closing dates — `expire_jobs`, PKT date logic, `tests/unit/job-dates.test.ts`.
- ⚪ Cron endpoint against live DB.

### Phase 4 — Public Website and Search
- 🟡 Homepage, Find Jobs, detail, company profiles — pages exist and build; not rendered against real data.
- 🟡 Search/filters (category, location, type, salary, sort, pagination) — `app/[locale]/jobs/page.tsx`, `lib/services/public.ts`; filters exist, no automated test hits the real query path.
- ✅ Expired jobs excluded — sitemap and search filter on deadline; `job-dates` tests.
- 🟡 Responsive design — screenshot check recorded in context.md (not re-run by me).
- 🟡 UI preservation — context.md lists deliberate changes; not independently compared.

### Phase 5 — Candidate and Resume
- ✅ Candidate profile/education/experience/skills — `lib/validation/candidate.ts` (28 tests), `candidate_profiles`/`resumes`.
- 🟡 Resume create/edit — builder pages exist; untested UI.
- ⚪ Resume upload / private storage — policies in `…05_storage.sql`; real Storage untested.
- ✅ Resume privacy against other users — RLS tests (table + storage emulation).
- 🟡 Candidate dashboard, saved jobs — `save` flow present; untested live.

### Phase 6 — Job Applications
- ✅ Internal applications, resume snapshot, duplicate guard, withdrawal — `apply_to_job`, `withdraw_application`; `tests/db/applications.test.ts`.
- ✅ External links + click tracking, click ≠ application — `record_external_click`, `job_external_clicks`.
- 🟡 Application questions — `application_answers`; UI not exercised.
- ✅ Status tracking/history — `set_application_status`, `application_events`.
- 🟡 Employer/candidate management pages — present, flagged PostgREST selects unverified.
- 🟡 Notifications — in-app table + `notify_*`; no e-mail.

### Phase 7 — Super Admin Dashboard
- 🟡 Dashboard, stats — `admin_stats` RPC; page untested.
- ✅ Job approval — see Phase 3.
- 🟡 User/employer/candidate management — one users page with suspend/activate (`set_user_status`); no user detail page.
- ✅ Company management — `admin_set_company_verification`.
- 🟡 Application management — read-only by design.
- 🟡 User verification — only Supabase e-mail confirmation; no admin verification action.
- ❌ Granular admin permissions — one all-powerful `admin` role.
- ✅ Audit logs — `write_audit`, `/admin/audit`; written by definer functions.
- 🟡 AdSense management — settings page and `components/ads/*` exist; untested; no approval.
- ✅ Destructive-operation safety — no admin job delete path; RLS limits employer delete to own, non-live jobs; `companies_delete_admin` exists at policy level (no UI evidence of a delete action found).

### Phase 8 — Bilingual Website and Content
- 🟡 English/Urdu — `lib/i18n/messages/*` (~1,234 keys per language per context.md; `tests/unit/i18n.test.ts` enforces key parity, not translation quality). Sample strings (`nav.*`) are real Urdu.
- ✅ `lang` and `dir` set per locale — `app/[locale]/layout.tsx:37`.
- ⚪ RTL visual correctness on dashboards.
- ✅ Language switcher — `components/LanguageSwitcher.tsx`.
- 🟡 Localized job content — per-language translations with "only available in…" notices.
- ✅ Localized metadata — `lib/seo/metadata.ts`, `tests/unit/seo.test.ts`.
- 🟡 Blog — admin CRUD + publish + public pages exist; **no blog categories management UI** (`blog_categories` table only); no articles.
- 🟡 Site settings, About, Contact, Privacy, Terms — present; legal text is generic and unreviewed.

### Phase 9 — SEO, AdSense, Production Readiness
- ✅ Titles/descriptions, canonical, OG, hreflang — `lib/seo/metadata.ts` + tests.
- ✅ Job structured data — `lib/seo/jsonld.ts` + tests.
- ✅ Sitemap, robots, ads.txt — `app/sitemap.ts`, `app/robots.ts`, `app/ads.txt/route.ts`, `lib/seo/adstxt.ts`.
- ⚪ Indexing readiness — nothing deployed; Search Console not set up.
- 🟡 AdSense — technical integration only. **Google approval: not obtained, not documented.**
- 🟡 Performance — never measured.
- 🟡 Security — headers present; **no CSP**; rate limiter fails open; no monitoring.
- ✅ Production build — `next build` exit 0.
- ⚪ Deployment — `vercel.json` has the cron only; `docs/deployment.md` exists; no deployment verified.
- 🟡 Mobile responsiveness — see Phase 4.

---

## D. Critical Issues

### Critical
None found that I could demonstrate. The biggest risk is unverified integration (see H-1).

### High
- **H-1. Never run against live Supabase.** Auth, Storage, signed URLs, PostgREST select shapes are unverified. Two selects are flagged by the author as likely to break (`.neq("applications.status","withdrawn")` embed filter; `resume_snapshot->applicant->>full_name`).
- **H-2. Env-admin login path (`lib/auth/env-admin.ts`, added in commit `37e28ef`, ~16 min before this audit) is untested and changes the auth model.**
  - On any failed sign-in where the submitted email+password equal `ADMIN_EMAIL`/`ADMIN_PASSWORD`, the server uses the **service-role key** to reset that account's password to the env value and force `email_confirm: true`, then re-promotes it with `provision_admin`. Consequences: the admin can never keep a different password (env always wins and re-promotes); a profile an admin deliberately demoted/suspended is re-promoted by the env account on login; the service-role key is now on the login request path.
  - It is gated on the submitted password already equalling the env value, so it does not let an attacker in. The risk is design/ops, not a bypass. It contradicts the earlier documented rule "admin only via `npm run admin:provision`" and `.env.example` text that says the password can be changed after first sign-in.
  - No unit or DB test covers it (the test suite passed 231/231 with or without it).
- **H-3. Staging may be running `legacy/v1` (Redis) rather than this codebase** (`context.md` changelog 2026-11-28). Unconfirmed. If so, none of this audit's findings describe what is deployed.

### Medium
- **M-1. No Content-Security-Policy**; no error monitoring or backups.
- **M-2. Rate limiter fails open** if the service key is missing or Supabase is unreachable.
- **M-3. `findAuthUserByEmail`** scans at most 20 × 200 = 4,000 auth users; beyond that it returns "not found" and then `createUser` fails (login would show a generic error). Better: look up the profile by email.
- **M-4. No authenticated e2e/browser tests.** All dashboards are unverified at runtime; DB tests use an emulated `auth`/`storage` schema.
- **M-5. Documentation drift** (see §F "Discrepancies").
- **M-6. Urdu and legal text unreviewed** — launch-blocking for content quality, and AdSense requires real, policy-compliant content.
- **M-7. Employer applications page marks an application "viewed" during page render** (idempotent RPC, but a GET with a side effect).

### Low
- L-1. Six `<img>` lint warnings (LCP/bandwidth).
- L-2. `next lint` is deprecated (removed in Next 16).
- L-3. Hand-written DB types; PostgREST selects not type-checked.
- L-4. Form validation errors lose typed input (redirect-based).
- L-5. Search has no stemming (`simple` config).
- L-6. No account-deletion UI, no blog-category UI, no admin user-detail page.

---

## E. Remaining Work (in dependency order)

**0. Prerequisite — environment**
1. Confirm which code staging/production runs (legacy v1 vs this app).
2. Confirm the Supabase project referenced in `.env.local` is the dedicated portal project (context.md warns that the account holds an unrelated `coupon-crawler` project); apply the 8 migrations; set Auth "Confirm email" and SMTP.

**Phase 1 (do first)**
3. Run real login/register/confirm/reset/callback flows against Supabase.
4. Decide the admin model: keep `npm run admin:provision` only, or keep env-admin (then add tests, drop password-overwrite-on-every-login, use profile lookup, update `.env.example`/docs). Add tests either way.

**Phases 2, 3, 5, 6 (live verification)**
5. End-to-end walkthrough per role: company creation/verification, invitations, job submit → admin approve → public visibility, resume upload/download (Storage), apply/withdraw, external click, notifications.
6. Fix whatever the two flagged PostgREST selects reveal.

**Phase 4**
7. Verify search/filter/sort/pagination with real data; add integration tests; replace `<img>` where sensible.

**Phase 7**
8. Add admin user-detail page, decide on admin permission granularity, add explicit audit of any destructive action.

**Phase 8**
9. Native review of Urdu; lawyer/owner review of Privacy and Terms; add blog-category UI; publish original articles; check RTL on every dashboard.

**Phase 9**
10. Add CSP (tuned for AdSense), monitoring, backups; run Lighthouse/mobile checks; deploy to staging then production; submit sitemap; apply for AdSense once content/traffic exist.

**Cross-cutting**
11. Add Playwright (or equivalent) tests for authenticated flows; generate Supabase types.

---

## F. Testing Results

Executed on 2026-12-05 in `nextjs-app/`:

| Check | Result |
|---|---|
| `tsc --noEmit` | **Passed**, exit 0, no errors |
| `next lint` | **Passed**, 0 errors, **6 warnings** (all `@next/no-img-element`) |
| `vitest run` | **231 passed / 0 failed / 0 skipped**, 14 files (db: accounts-companies 22, jobs 32, applications 27, contact 3, migrations 2; unit: i18n 8, seo 11, job-dates 10, candidate-validation 28, core 24, employer-i18n 3, employer-validation 15, legacy-transform 9, admin-validation 37) |
| `next build` | **Succeeded**, exit 0 |

**Could not be tested / not tested by me:** live Supabase connection and migrations on the remote project; Auth e-mail flows; Storage uploads/signed URLs; every authenticated page in a browser; search against real data; admin/employer/candidate UIs; Urdu quality and RTL on dashboards; Lighthouse/performance; deployment on Vercel; cron; Resend e-mail; AdSense rendering; the new env-admin login path (no automated test exists for it).

**Missing tests:** env-admin login; authenticated e2e; public search integration; storage via real Supabase; i18n translation quality.

**Test limitations to keep in mind:** DB tests run on PGlite with a stubbed `auth`/`storage` schema (`tests/db/supabase-stub.sql`); passing them proves SQL logic and RLS expressions, not Supabase platform behaviour.

**Discrepancies between docs and code**
- `context.md` §15 says `.env.local` "still contains only the old v1 variables"; it now contains Supabase variables and `ADMIN_PASSWORD`.
- `context.md` §6 (edited in `37e28ef`) is corrupted: it contains a literal `\n`, and backticks/escapes were eaten ("pm run admin:provision", "uth.getUser()").
- `context.md` header and §17 still say 221 tests / last updated 2026-11-23; actual is 231 tests (the changelog mentions 231).
- §6 says "Admin only via `npm run admin:provision`" in the original text, but the code now also provisions admin through login (H-2).
- `docs/admin-auth-fix-report.md` was committed with the login fix; I did not evaluate its claims, and it records no live test evidence that I verified.
- `context.md` §16 marks phases 1–8 ✅ while §18 lists them as untested live; this audit treats the §18 caveats as controlling.

Side effect of this audit: `next build` / `tsc` wrote git-ignored output (`.next`, `tsconfig.tsbuildinfo`). No tracked file, database record or dependency was changed.

---

## G. Recommended Next Phase

**Do not start new feature work. Finish the "Phase 0/1 live verification" step first**, because every phase's completion depends on it:

1. Confirm what staging runs and that the Supabase project is the right one; apply migrations.
2. Walk through registration → confirm → login for all three roles on a staging deployment using test accounts (not production data).
3. Decide and test the admin model (H-2).
4. Then run the job → approval → public → apply chain end to end (Phases 3, 4, 6) and fix the PostgREST selects.

That one pass converts most of the nine PARTIAL statuses into verifiable COMPLETE ones; content/legal/Urdu review and CSP can proceed in parallel but are not blocked by it.
