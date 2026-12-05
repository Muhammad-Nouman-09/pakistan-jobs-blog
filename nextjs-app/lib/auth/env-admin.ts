import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";

type EnsureResult =
  | { ok: true }
  | { ok: false; reason: "not_configured" | "misconfigured" | "failed" };

function configuredAdmin() {
  const email = (process.env.ADMIN_EMAIL ?? "").trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD ?? "";
  if (!email && !password) return null;
  if (!email || !password) return "misconfigured" as const;
  return { email, password };
}

export function matchesConfiguredAdminEmail(email: string): boolean {
  const cfg = configuredAdmin();
  return !!cfg && cfg !== "misconfigured" && email.trim().toLowerCase() === cfg.email;
}

/**
 * Ensures the env-configured admin account exists in Supabase Auth and can sign in with the
 * configured password. Used only when the submitted credentials match the configured admin
 * email+password. Never logs or returns secrets.
 */
export async function ensureEnvAdminAccount(): Promise<EnsureResult> {
  const cfg = configuredAdmin();
  if (!cfg) return { ok: false, reason: "not_configured" };
  if (cfg === "misconfigured") return { ok: false, reason: "misconfigured" };

  const admin = createAdminClient();
  if (!admin) return { ok: false, reason: "failed" };

  try {
    const user = await findAuthUserByEmail(admin, cfg.email);
    if (!user) {
      const { data, error } = await admin.auth.admin.createUser({
        email: cfg.email,
        password: cfg.password,
        email_confirm: true,
        user_metadata: { full_name: "Site Administrator", role: "admin" }
      });
      if (error || !data.user) return { ok: false, reason: "failed" };
      const promoted = await admin.rpc("provision_admin", { p_email: cfg.email });
      if (promoted.error) return { ok: false, reason: "failed" };
      return { ok: true };
    }

    const { error: updateError } = await admin.auth.admin.updateUserById(user.id, {
      password: cfg.password,
      email_confirm: true,
      user_metadata: { ...(user.user_metadata ?? {}), full_name: user.user_metadata?.full_name || "Site Administrator" }
    });
    if (updateError) return { ok: false, reason: "failed" };

    const promoted = await admin.rpc("provision_admin", { p_email: cfg.email });
    if (promoted.error) return { ok: false, reason: "failed" };
    return { ok: true };
  } catch {
    return { ok: false, reason: "failed" };
  }
}

async function findAuthUserByEmail(admin: SupabaseClient, email: string) {
  const target = email.trim().toLowerCase();
  let page = 1;
  const perPage = 200;
  for (;;) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
    if (error) throw error;
    const users = data?.users ?? [];
    const match = users.find((u) => (u.email ?? "").trim().toLowerCase() === target);
    if (match) return match;
    if (users.length < perPage) return null;
    page += 1;
    if (page > 20) return null;
  }
}
