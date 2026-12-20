import Link from "next/link";
import JobForm from "@/components/jobs/JobForm";
import Flash from "@/components/ui/Flash";
import { noindexMetadata } from "@/lib/seo/metadata";
import { companyOptions } from "@/lib/services/admin";
import { loadCategories } from "@/lib/services/jobs";
import { one } from "@/lib/utils";
import { type PageProps } from "@/lib/page";
import { adminPage } from "../../_ctx";

export const metadata = noindexMetadata("Post a job");

/** Admin posts a job on behalf of any company. Same editor as employers; "Save and publish" approves it at once. */
export default async function AdminNewJobPage(props: PageProps) {
  const { t, sp, supabase, locale, path } = await adminPage(props);
  const [companies, categories] = await Promise.all([companyOptions(supabase), loadCategories(supabase)]);
  const wanted = one(sp.company);
  return (
    <>
      <p><Link href={path("/jobs")}>← {t("action.back")}</Link></p>
      <h2>{t("admin.jobs.post")}</h2>
      <Flash params={sp} t={t} />
      {companies.length === 0 ? (
        <div className="notice warn">
          <p style={{ margin: 0 }}>{t("admin.jobs.noCompanies")}</p>
          <p><Link className="btn btn-accent btn-small" href={path("/companies/new")}>{t("admin.company.create")}</Link></p>
        </div>
      ) : (
        <>
          <p className="muted">{t("admin.jobs.postHelp")} <Link href={path("/companies/new")}>{t("admin.company.create")}</Link></p>
          <JobForm locale={locale} t={t} area="admin" job={null} categories={categories}
            companies={companies.map((c) => ({ id: c.id, name: c.verified ? c.name : `${c.name} (${t("admin.jobs.unverified")})` }))}
            companyId={companies.find((c) => c.id === wanted)?.id} />
        </>
      )}
    </>
  );
}
