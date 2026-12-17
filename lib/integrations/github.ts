import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "../supabase/admin";
import { decrypt } from "../crypto";

/**
 * The ONLY place a GitHub token is decrypted for agent use. Agents get read-only GETs on an
 * allowlist of paths; they never see the token and cannot make writes.
 */
const SEG = "[\\w.-]+";
const ALLOWED = [
  new RegExp(`^/user/repos(\\?[\\w=&.-]*)?$`),
  new RegExp(`^/repos/${SEG}/${SEG}$`),
  new RegExp(`^/repos/${SEG}/${SEG}/(commits|issues|pulls)(\\?[\\w=&.-]*)?$`),
  new RegExp(`^/repos/${SEG}/${SEG}/contents(/[\\w./@ -]*)?(\\?ref=[\\w./-]+)?$`),
];

export function isAllowedGithubPath(path: unknown): boolean {
  if (typeof path !== "string" || path.length > 300 || !path.startsWith("/")) return false;
  if (path.includes("..") || path.includes("//") || path.includes("\0")) return false;
  return ALLOWED.some((r) => r.test(path));
}

export type GithubDeps = { admin: SupabaseClient | null; fetchFn: typeof fetch; decryptFn: (s: string) => string };
const defaults = (): GithubDeps => ({ admin: createAdminClient(), fetchFn: fetch, decryptFn: decrypt });

export async function githubGet(ownerId: string, path: string, deps?: GithubDeps): Promise<unknown> {
  if (!isAllowedGithubPath(path)) throw new Error("That GitHub path is not allowed");
  const d = deps ?? defaults();
  if (!d.admin) throw new Error("Integrations are not configured on the server");
  const { data } = await d.admin.from("integrations").select("token_enc").eq("owner_id", ownerId).eq("provider", "github").eq("status", "connected").maybeSingle();
  if (!data) throw new Error("GitHub is not connected, or its token was rejected. Reconnect it on the Integrations page");
  let token: string;
  try { token = d.decryptFn(data.token_enc); } catch { throw new Error("The stored GitHub token could not be decrypted"); }

  const res = await d.fetchFn(`https://api.github.com${path}`, {
    method: "GET",
    headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "darko" },
    signal: AbortSignal.timeout(15_000),
  });
  if (res.status === 401) {
    await d.admin.from("integrations").update({ status: "error", last_error: "GitHub rejected the token", updated_at: new Date().toISOString() }).eq("owner_id", ownerId).eq("provider", "github");
    throw new Error("GitHub rejected the token. Reconnect it on the Integrations page");
  }
  if (!res.ok) throw new Error(`GitHub returned ${res.status}`);
  await d.admin.from("integrations").update({ last_sync: new Date().toISOString(), last_error: null }).eq("owner_id", ownerId).eq("provider", "github");
  return res.json();
}