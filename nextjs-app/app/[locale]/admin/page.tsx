import Link from "next/link";
import AuditTable from "@/components/admin/AuditTable";
import Flash from "@/components/ui/Flash";
import SetupNotice from "@/components/ui/SetupNotice";
import StatusBadge from "@/components/ui/StatusBadge";
import { isConfigured } from "@/lib/env";
import { getStats, oldestPendingCompanies, oldestPendingJobs, recentAudit } from "@/lib/services/admin";
import { formatDate, formatNumber } from "@/lib/utils";
import { type PageProps } from "@/lib/page";
import { adminPage } from "./_ctx";

export default async function AdminOverviewPage(props: PageProps) {
  const { locale, t, sp, supabase, path } = await adminPage(props);
  const [stats, jobs, companies, audit] = await Promise.all([
    getStats(supabase), oldestPendingJobs(supabase, 5), oldestPendingCompanies(supabase, 5), recentAudit(supabase, 10)
  ]);
  const n = (v: number | undefined) => formatNumber(v ?? 0, locale);
  // [label key, value, link, needs attention]
  const cards: [string, number | undefined, string, boolean][] = [
    ["admin.stat.pendingJobs", stats?.pending_jobs, path("/jobs?status=pending_review"), true],
    ["admin.stat.pendingCompanies", stats?.pending_companies, path("/companies"), true],
    ["admin.stat.jobs", stats?.jobs, path("/jobs?status=all"), false], ["admin.stat.publishedJobs", stats?.published_jobs, path("/jobs?status=approved"), false],
    ["admin.stat.companies", stats?.companies, path("/companies"), false], ["admin.stat.applications", stats?.applications, path("/applications"), false],
    ["admin.stat.users", stats?.users, path("/users"), false], ["admin.stat.employers", stats?.employers, path("/users?role=employer"), false],
    ["admin.stat.candidates", stats?.candidates, path("/users?role=job_seeker"), false], ["admin.stat.clicks", stats?.external_clicks, path("/reports"), false]
  ];
  return (
    <>
      {!isConfigured() && <SetupNotice t={t} />}
      <Flash params={sp} t={t} />
      <section className="panel" aria-labelledby="quick-actions">
        <h2 id="quick-actions">{t("admin.quick.title")}</h2>
        <div className="row-actions">
          <Link className="btn btn-accent" href={path("/jobs/new")}>+ {t("admin.jobs.post")}</Link>
          <Link className="btn btn-outline" href={path("/jobs")}>{t("admin.quick.reviewJobs")}{stats?.pending_jobs ? ` (${n(stats.pending_jobs)})` : ""}</Link>
          <Link className="btn btn-outline" href={path("/companies/new")}>+ {t("admin.company.create")}</Link>
          <Link className="btn btn-outline" href={path("/blog/new")}>+ {t("admin.quick.newPost")}</Link>
          <Link className="btn btn-outline" href={path("/users")}>{t("admin.tab.users")}</Link>
        </div>
      </section>
      <p className="muted">{t("admin.overview.note")}</p>
      <div className="dash-grid">
        {cards.map(([key, v, href, attention]) => (
          <Link className={`stat-card stat-link${attention && v ? " attention" : ""}`} href={href} key={key}><b>{n(v)}</b><span>{t(key)}</span></Link>
        ))}
      </div>

      <div className="grid-2">
        <section className="panel" aria-labelledby="pending-jobs">
          <h2 id="pending-jobs">{t("admin.overview.pendingJobs")}</h2>
          {jobs.length === 0 ? <p className="muted">{t("admin.overview.noPendingJobs")}</p> : (
            <ul className="timeline">
              {jobs.map((j) => (
                <li key={j.id}>
                  <Link href={path(`/jobs/${j.id}`)}>{j.title || t("admin.job.untitled")}</Link>
                  <br /><span className="muted">{j.company_name} · {formatDate(j.updated_at, locale)}</span>
                </li>
              ))}
            </ul>
          )}
          <p><Link className="btn btn-outline btn-small" href={path("/jobs")}>{t("admin.overview.allPending")}</Link></p>
        </section>
        <section className="panel" aria-labelledby="pending-companies">
          <h2 id="pending-companies">{t("admin.overview.pendingCompanies")}</h2>
          {companies.length === 0 ? <p className="muted">{t("admin.overview.noPendingCompanies")}</p> : (
            <ul className="timeline">
              {companies.map((c) => (
                <li key={c.id}>
                  <Link href={path(`/companies/${c.id}`)}>{c.name}</Link> <StatusBadge kind="companyStatus" value={c.verification_status} t={t} />
                  <br /><span className="muted">{formatDate(c.created_at, locale)}</span>
                </li>
              ))}
            </ul>
          )}
          <p><Link className="btn btn-outline btn-small" href={path("/companies")}>{t("admin.overview.allPending")}</Link></p>
        </section>
      </div>

      <section className="panel" aria-labelledby="recent-activity">
        <h2 id="recent-activity">{t("admin.overview.activity")}</h2>
        <AuditTable rows={audit} locale={locale} t={t} withMetadata={false} />
        <p><Link className="btn btn-outline btn-small" href={path("/audit")}>{t("admin.overview.allActivity")}</Link></p>
      </section>
    </>
  );
}
