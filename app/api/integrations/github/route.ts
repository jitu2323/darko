import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { encrypt } from "@/lib/crypto";

const json = (error: string, status: number) => NextResponse.json({ error }, { status });

// Connect: validates the token with GitHub, then stores it encrypted. The token is never returned or logged.
export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return json("Not signed in.", 401);
  let body: { token?: unknown };
  try { body = await request.json(); } catch { return json("Invalid request body.", 400); }
  const token = typeof body.token === "string" ? body.token.trim() : "";
  if (token.length < 20 || token.length > 255 || !/^[\w-]+$/.test(token)) return json("That does not look like a GitHub token.", 400);

  const admin = createAdminClient();
  if (!admin) return json("The server is not configured for integrations (SUPABASE_SERVICE_ROLE_KEY).", 503);
  let enc: string;
  try { enc = encrypt(token); } catch { return json("The server is missing INTEGRATION_ENCRYPTION_KEY (64 hex characters).", 503); }

  let res: Response;
  try {
    res = await fetch("https://api.github.com/user", { headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "User-Agent": "darko" }, signal: AbortSignal.timeout(15_000) });
  } catch { return json("Could not reach GitHub. Try again.", 502); }
  if (res.status === 401) return json("GitHub rejected this token.", 400);
  if (!res.ok) return json(`GitHub returned ${res.status}.`, 502);
  const user = await res.json();
  const scopes = res.headers.get("x-oauth-scopes");

  const { error } = await admin.from("integrations").upsert({
    owner_id: auth.user.id, provider: "github", status: "connected", account: String(user.login ?? "").slice(0, 100),
    scopes: scopes ? scopes.slice(0, 200) : "fine-grained token", token_enc: enc, last_sync: new Date().toISOString(), last_error: null, updated_at: new Date().toISOString(),
  }, { onConflict: "owner_id,provider" });
  if (error) return json("Could not save the connection. Have the migrations been applied?", 500);
  await supabase.from("activity_logs").insert({ actor: "owner", event: "integration.connected", detail: { provider: "github", account: user.login } });
  return NextResponse.json({ ok: true, account: user.login });
}

export async function DELETE() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return json("Not signed in.", 401);
  const { error } = await supabase.from("integrations").delete().eq("provider", "github");
  if (error) return json("Could not disconnect.", 500);
  await supabase.from("activity_logs").insert({ actor: "owner", event: "integration.disconnected", detail: { provider: "github" } });
  return NextResponse.json({ ok: true });
}