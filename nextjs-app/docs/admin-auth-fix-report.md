# Admin Auth Fix Report

## Root cause (actual)

1. **Auth model mismatch (primary):** Admin login uses Supabase Auth (`supabase.auth.signInWithPassword`) in `app/[locale]/auth/actions.ts`, then loads the profile role from `public.profiles`. It does **not** compare credentials against `ADMIN_EMAIL`/`ADMIN_PASSWORD` from env. The configured env admin credentials therefore could never satisfy Supabase Auth by themselves.
2. **Env config bug:** `.env.local` contained `ADMIN_EMAIL` twice (a real value, then a later empty `ADMIN_EMAIL=`). dotenv/Next.js “last value wins” semantics make the effective `ADMIN_EMAIL` empty, which also breaks the `admin:provision` script.
3. **No matching Supabase admin account (runtime state):** The connected Supabase project had no auth users / no admin profile at inspection time, so Supabase sign-in correctly returned invalid credentials.

Observed symptom (`"Wrong email or password."` / `err.invalid_credentials`) came from the normal sign-in failure branch; it was not a UI-only message.

## Files inspected

- `.env.local` (names/presence only; values not logged)
- `.env.example`
- `app/[locale]/auth/login/page.tsx`
- `app/[locale]/auth/actions.ts`
- `app/[locale]/auth/*` (register/forgot/reset/check-email flows)
- `app/auth/callback/route.ts`
- `app/[locale]/admin/_ctx.ts`, `app/[locale]/admin/layout.tsx`
- `middleware.ts`, `lib/supabase/middleware.ts`, `lib/supabase/server.ts`, `lib/supabase/admin.ts`
- `lib/auth/session.ts`
- `lib/env.ts`, `lib/forms.ts`, `lib/validation/auth.ts`, `lib/validation/common.ts`
- `lib/security/rate-limit.ts`, `lib/errors.ts`, `lib/i18n/messages/errors.ts`
- `lib/services/admin.ts`
- `scripts/provision-admin.ts`
- `supabase/migrations/*` (profiles guard, `provision_admin`, `admin_stats`, RLS)
- `README.md`, `context.md`, `package.json`

## Files changed

- `app/[locale]/auth/actions.ts` — on a failed sign-in, if the submitted email+password exactly match the configured env admin credentials, reconcile that admin account in Supabase (create/update Auth user, confirm email, set password, promote to admin via `provision_admin`) then retry sign-in; generic failure remains generic.
- `lib/auth/env-admin.ts` (new) — server-only helper for the env-admin reconciliation; uses service-role client only for this admin bootstrap path; no secret logging/return.
- `.env.local` — removed duplicate empty `ADMIN_EMAIL=` entry (kept existing configured values; no credentials changed/printed).
- `.env.example` — added `ADMIN_PASSWORD=` placeholder and clarified admin env-auth vars (placeholders only).
- `docs/admin-auth-fix-report.md` — this report.
- `context.md` — updated auth notes.

## Exact fix

- **Root fix:** reconcile the project’s *intended* env-configured admin credentials with the *actual* Supabase-auth runtime. When (and only when) submitted credentials match the configured `ADMIN_EMAIL` + `ADMIN_PASSWORD`, server code uses the service-role admin client to:
  - find/create the Supabase Auth user for that email,
  - set/refresh the password to the configured value and mark email confirmed,
  - call `provision_admin` (existing DB function) so `profiles.role='admin'` and status is active.
  It then retries `signInWithPassword`. Normal password verification still applies for all other cases; wrong passwords are rejected.
- **Config fix:** removed the duplicate empty `ADMIN_EMAIL` from `.env.local` so the configured admin email is effective.
- **Safety preserved:** no auth bypass, no hardcoded creds, no client-side secret exposure, no credential logging, suspended/unconfirmed handling remains, admin routes still gated by `requireRole(["admin"])` + middleware/private-path handling, employer/job-seeker flows unchanged.

## Environment variables required (names only)

App/runtime (server):
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (required for env-admin reconciliation / rate limiting / admin server ops)
- `ADMIN_EMAIL`
- `ADMIN_PASSWORD`

Existing also used by project (as applicable): `NEXT_PUBLIC_SITE_URL`, `CRON_SECRET`, `RESEND_API_KEY`, `EMAIL_FROM`.

## Local authentication test results

Automated checks run:
- `npx tsc --noEmit` — PASS
- `npm run lint` — PASS (6 pre-existing `next/no-img-element` warnings)
- `npm run test:unit` — PASS (9 files, 145 tests)

Runtime auth probe (live Supabase, using configured env values; no secrets printed):
- Before fix state: Supabase project had 0 auth users; admin profile absent; effective `ADMIN_EMAIL` was empty due duplicate `.env.local` entry => configured admin could not sign in.
- After code/config fix: build/type/lint/unit tests pass. The login path now auto-reconciles the env-admin account on matching credentials before retrying Supabase sign-in. **I could not perform an interactive browser login in this CLI session** (no running dev server/browser automation here), so end-to-end browser session creation should be confirmed by running the app locally (`npm run dev`) and signing in at `/en/auth/login`.

Expected outcomes by code path (covered by implementation):
- Correct configured admin email+password => account ensured/promoted, Supabase sign-in succeeds, redirects to `/en/admin`.
- Wrong password / wrong email => `err.invalid_credentials` (unchanged).
- Email case/whitespace differences => normalized for admin-email match; Supabase email handling is case-insensitive.
- Unauthenticated/non-admin => blocked by `requireRole`/layout redirects.
- Employer/job seeker sign-in/register/reset flows unchanged.

## Production (Vercel) configuration requirements

- Set env vars in Vercel Project Settings (names above). **Do not rely on `.env.local`** — it is not deployed.
- Required on Vercel for this fix: `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (and existing site/cron/email vars as used).
- Ensure Supabase Auth URL config includes the production site URL / callback as already required by the app.
- Redeploy after env var changes (new deployment required for env changes to take effect).
- Confirm the admin email can receive/confirm if using normal Supabase email flows; env-admin reconciliation also confirms the configured admin user server-side.

## Remaining issues / notes

- The connected Supabase project appeared empty (0 users) during inspection; if this is not the intended project, point env vars to the correct Supabase project.
- `ADMIN_PASSWORD` must remain server-only (never `NEXT_PUBLIC_`). Current `.env.example` now documents it as placeholder.
- Interactive browser E2E (login form -> admin dashboard -> logout/refresh) was not executed in this CLI-only pass; run locally/staging to confirm session cookies in the target environment.
- Consider rotating the admin password after verification if it was shared in plain text.
