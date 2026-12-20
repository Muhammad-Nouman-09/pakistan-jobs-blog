"use server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { siteUrl } from "@/lib/env";
import { isLocale, localePath, DEFAULT_LOCALE, type Locale } from "@/lib/i18n/config";
import { formToObject, parseWith, redirectWith, safeNext } from "@/lib/forms";
import { LIMITS, rateLimit } from "@/lib/security/rate-limit";
import { forgotSchema, loginSchema, registerSchema, resetSchema } from "@/lib/validation/auth";
import { dashboardPath } from "@/lib/auth/session";
import { ensureEnvAdminAccount, matchesConfiguredAdminEmail } from "@/lib/auth/env-admin";

const loc = (v: unknown): Locale => (isLocale(v) ? v : DEFAULT_LOCALE);

/** Login page to land on after confirming the e-mail, keeping a same-site target (e.g. an invitation link). */
function loginAfterConfirm(locale: Locale, next: unknown): string {
  const login = localePath(locale, "/auth/login");
  const target = safeNext(typeof next === "string" ? next : null, "");
  return target ? `${login}?next=${encodeURIComponent(target)}` : login;
}

export async function signOutAction(fd: FormData) {
  const locale = loc(fd.get("locale"));
  const supabase = await createClient();
  await supabase?.auth.signOut();
  redirect(localePath(locale));
}

export async function loginAction(fd: FormData) {
  const o = formToObject(fd);
  const locale = loc(o.locale);
  const back = localePath(locale, "/auth/login") + (o.next ? `?next=${encodeURIComponent(String(o.next))}` : "");
  const p = parseWith(loginSchema, o);
  if (!p.ok) redirectWith(back, { error: p.error });
  if (!(await rateLimit("login", { ...LIMITS.login, identifier: p.data.email }))) redirectWith(back, { error: "err.rate_limited" });

  const supabase = await createClient();
  if (!supabase) redirectWith(back, { error: "err.not_configured" });

  const attemptSignIn = () => supabase.auth.signInWithPassword({ email: p.data.email, password: p.data.password });
  let { data, error } = await attemptSignIn();

  // Env-configured admin: if the submitted credentials match the configured admin values,
  // ensure that account exists in Supabase Auth/profile and is promoted, then retry sign-in.
  if ((error || !data.user) && matchesConfiguredAdminEmail(p.data.email) && p.data.password === (process.env.ADMIN_PASSWORD ?? "")) {
    const ensured = await ensureEnvAdminAccount();
    if (ensured.ok) ({ data, error } = await attemptSignIn());
    else if (ensured.reason === "misconfigured" || ensured.reason === "not_configured") {
      // fall through to the normal invalid-credentials response
    } else {
      redirectWith(back, { error: "err.generic" });
    }
  }

  if (error || !data.user) {
    // Same message for unknown e-mail and wrong password (no account enumeration).
    redirectWith(back, { error: /not confirmed/i.test(error?.message ?? "") ? "err.email_not_confirmed" : "err.invalid_credentials" });
  }
  const isEnvAdmin = matchesConfiguredAdminEmail(p.data.email) && p.data.password === (process.env.ADMIN_PASSWORD ?? "");
  let { data: profile } = await supabase.from("profiles").select("role,status").eq("id", data.user.id).maybeSingle();
  // The configured admin may have registered normally first (same password): promote that account too.
  if (profile && profile.role !== "admin" && isEnvAdmin && (await ensureEnvAdminAccount()).ok) {
    ({ data: profile } = await supabase.from("profiles").select("role,status").eq("id", data.user.id).maybeSingle());
  }
  if (!profile) redirectWith(back, { error: "err.generic" });
  if (profile.status === "suspended") {
    await supabase.auth.signOut();
    redirect(localePath(locale, "/auth/suspended"));
  }
  const fallback = localePath(locale, dashboardPath(profile.role));
  // The language may have been switched on the login page: move the target into the chosen language.
  const next = safeNext(typeof o.next === "string" ? o.next : null, fallback).replace(/^\/(en|ur)(?=[/?#]|$)/, `/${locale}`);
  redirect(next.startsWith(`/${locale}/`) || next === `/${locale}` ? next : fallback);
}

export async function registerAction(fd: FormData) {
  const o = formToObject(fd);
  const locale = loc(o.locale);
  const back = localePath(locale, `/auth/register${o.role === "employer" ? "?role=employer" : ""}`);
  const p = parseWith(registerSchema, o);
  if (!p.ok) redirectWith(back, { error: p.error });
  if (!(await rateLimit("register", { ...LIMITS.register }))) redirectWith(back, { error: "err.rate_limited" });

  const supabase = await createClient();
  if (!supabase) redirectWith(back, { error: "err.not_configured" });
  const { error } = await supabase.auth.signUp({
    email: p.data.email,
    password: p.data.password,
    options: {
      // `role` is only a REQUEST. The database trigger whitelists it (employer | job_seeker); admin is impossible.
      data: { full_name: p.data.full_name, role: p.data.role },
      emailRedirectTo: `${siteUrl()}/auth/callback?next=${encodeURIComponent(loginAfterConfirm(locale, o.next))}`
    }
  });
  if (error && !/already|registered/i.test(error.message)) redirectWith(back, { error: "err.signup_failed" });
  // Identical outcome whether or not the address already exists (no account enumeration).
  redirect(localePath(locale, "/auth/check-email"));
}

export async function forgotAction(fd: FormData) {
  const o = formToObject(fd);
  const locale = loc(o.locale);
  const back = localePath(locale, "/auth/forgot");
  const p = parseWith(forgotSchema, o);
  if (!p.ok) redirectWith(back, { error: p.error });
  if (!(await rateLimit("password-reset", { ...LIMITS.passwordReset, identifier: p.data.email }))) redirectWith(back, { error: "err.rate_limited" });
  const supabase = await createClient();
  if (supabase) {
    await supabase.auth.resetPasswordForEmail(p.data.email, {
      redirectTo: `${siteUrl()}/auth/callback?next=${encodeURIComponent(localePath(locale, "/auth/reset"))}`
    });
  }
  redirectWith(back, { msg: "auth.resetSent" });
}

export async function resetPasswordAction(fd: FormData) {
  const o = formToObject(fd);
  const locale = loc(o.locale);
  const back = localePath(locale, "/auth/reset");
  const p = parseWith(resetSchema, o);
  if (!p.ok) redirectWith(back, { error: p.error });
  const supabase = await createClient();
  if (!supabase) redirectWith(back, { error: "err.not_configured" });
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirectWith(localePath(locale, "/auth/forgot"), { error: "err.link_expired" });
  const { error } = await supabase.auth.updateUser({ password: p.data.password });
  if (error) redirectWith(back, { error: "err.generic" });
  await supabase.auth.signOut();
  redirectWith(localePath(locale, "/auth/login"), { msg: "auth.passwordChanged" });
}

export async function resendConfirmationAction(fd: FormData) {
  const o = formToObject(fd);
  const locale = loc(o.locale);
  const back = localePath(locale, "/auth/check-email");
  const p = parseWith(forgotSchema, o);
  if (!p.ok) redirectWith(back, { error: p.error });
  if (!(await rateLimit("resend", { limit: 3, windowSec: 3600, identifier: p.data.email }))) redirectWith(back, { error: "err.rate_limited" });
  const supabase = await createClient();
  await supabase?.auth.resend({ type: "signup", email: p.data.email, options: { emailRedirectTo: `${siteUrl()}/auth/callback?next=${encodeURIComponent(localePath(locale, "/auth/login"))}` } });
  redirectWith(back, { msg: "auth.confirmationResent" });
}
