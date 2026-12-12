import Link from "next/link";
import Flash from "@/components/ui/Flash";
import { saveJobAction } from "@/lib/actions/job-actions";
import { noindexMetadata } from "@/lib/seo/metadata";
import { companyOptions } from "@/lib/services/admin";
import { loadCategories } from "@/lib/services/jobs";
import { one, todayPK } from "@/lib/utils";
import { type PageProps } from "@/lib/page";
import { adminPage } from "../../_ctx";

export const metadata = noindexMetadata("Post a job");

/**
 * Admin posts a job with just title, description and contact details. Salary, timing, location etc. go in the description.
 * The database still requires a company, category, city and future deadline, so those are filled with neutral defaults.
 */
export default async function AdminNewJobPage(props: PageProps) {
  const { t, sp, supabase, locale, path } = await adminPage(props);
  const [companies, categories] = await Promise.all([companyOptions(supabase), loadCategories(supabase)]);
  const wanted = one(sp.company);
  const deadline = todayPK(new Date(Date.now() + 30 * 86400000));
  return (
    <>
      <p><Link href={path("/jobs")}>← {t("action.back")}</Link></p>
      <h2>{t("admin.jobs.post")}</h2>
      <Flash params={sp} t={t} />
      {companies.length === 0 ? (
        <div className="notice warn">
          <p style={{ margin: 0 }}>{t("admin.jobs.noCompanies")}</p>
          <p><Link className="btn btn-green btn-small" href={path("/companies/new")}>{t("admin.company.create")}</Link></p>
        </div>
      ) : (
        <form action={saveJobAction}>
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="area" value="admin" />
          <input type="hidden" name="default_language" value={locale} />
          <input type="hidden" name="category_id" value={categories[0]?.id ?? ""} />
          <input type="hidden" name="employment_type" value="full_time" />
          <input type="hidden" name="workplace_type" value="onsite" />
          <input type="hidden" name="application_method" value="internal" />
          <input type="hidden" name="city" value="Pakistan" />
          <input type="hidden" name="deadline" value={deadline} />
          <div className="panel">
            <label htmlFor="company_id">{t("jobform.company")} *</label>
            <select id="company_id" name="company_id" required defaultValue={companies.find((c) => c.id === wanted)?.id ?? companies[0].id}>
              {companies.map((c) => <option key={c.id} value={c.id}>{c.verified ? c.name : `${c.name} (${t("admin.jobs.unverified")})`}</option>)}
            </select>
            <label htmlFor="title">{t("jobform.f.title")} *</label>
            <input id="title" name={`tr.${locale}.title`} required minLength={3} maxLength={200} />
            <label htmlFor="description">{t("jobform.f.description")} *</label>
            <textarea id="description" name={`tr.${locale}.description`} rows={12} required minLength={30} maxLength={20000} />
            <p className="muted">Include everything here: salary, timing, location, requirements, vacancies and last date.</p>
            <label htmlFor="contact">Contact details *</label>
            <textarea id="contact" name={`tr.${locale}.how_to_apply`} rows={4} required maxLength={5000} />
          </div>
          <p className="row-actions">
            <button className="btn btn-outline" type="submit" name="intent" value="draft">{t("jobform.saveDraft")}</button>
            <button className="btn btn-green" type="submit" name="intent" value="publish">{t("jobform.savePublish")}</button>
          </p>
        </form>
      )}
    </>
  );
}
