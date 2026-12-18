import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { generateToken, normalizeCode, sha256 } from "@/lib/devices/auth";

// The companion exchanges a single-use pairing code for a long-lived device token (shown once).
export async function POST(request: Request) {
  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ error: "Server is not configured for devices." }, { status: 503 });
  // Brute-force protection: 20 attempts per 10 minutes per client address. Fails closed if the limiter is unavailable.
  const ip = (request.headers.get("x-forwarded-for") ?? "unknown").split(",")[0].trim().slice(0, 64);
  const { data: allowed, error: rlError } = await admin.rpc("check_rate_limit", { p_key: `register:${ip}`, p_max: 20, p_window_seconds: 600 });
  if (rlError) return NextResponse.json({ error: "Server is not ready. Have the migrations been applied?" }, { status: 503 });
  if (!allowed) return NextResponse.json({ error: "Too many attempts. Try again later." }, { status: 429 });
  let body: { code?: unknown; name?: unknown; platform?: unknown };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  if (typeof body.code !== "string" || body.code.length > 40) return NextResponse.json({ error: "Invalid or expired code." }, { status: 400 });
  const code = normalizeCode(body.code);
  if (code.length !== 12) return NextResponse.json({ error: "Invalid or expired code." }, { status: 400 });
  // Also rate-limit attempts against the specific pairing code. This remains effective
  // even if a caller can influence forwarding headers at an upstream proxy.
  const { data: codeAllowed, error: codeRlError } = await admin.rpc("check_rate_limit", {
    p_key: `register:code:${sha256(code)}`, p_max: 10, p_window_seconds: 600,
  });
  if (codeRlError) return NextResponse.json({ error: "Server is not ready. Have the migrations been applied?" }, { status: 503 });
  if (!codeAllowed) return NextResponse.json({ error: "Too many attempts for this pairing code. Generate a new code." }, { status: 429 });

  const { data: row } = await admin.from("devices").select("id,pairing_expires_at").eq("pairing_hash", sha256(code)).is("token_hash", null).maybeSingle();
  if (!row || !row.pairing_expires_at || new Date(row.pairing_expires_at) < new Date()) {
    return NextResponse.json({ error: "Invalid or expired code." }, { status: 400 });
  }
  const token = generateToken();
  const clip = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
  const { data: done } = await admin.from("devices").update({
    token_hash: sha256(token), pairing_hash: null, pairing_expires_at: null,
    name: clip(body.name, 60) || "Windows PC", platform: clip(body.platform, 40) || null, last_seen_at: new Date().toISOString(),
  }).eq("id", row.id)
    .eq("pairing_hash", sha256(code))
    .gt("pairing_expires_at", new Date().toISOString())
    .is("token_hash", null)
    .select("id");
  if (!done?.length) return NextResponse.json({ error: "Invalid or expired code." }, { status: 400 }); // lost a race: code already used
  return NextResponse.json({ token, deviceId: row.id });
}