import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { generatePairingCode, normalizeCode, sha256 } from "@/lib/devices/auth";

// Owner creates a single-use pairing code (valid 10 minutes). Only a hash is stored.
export async function POST() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  const code = generatePairingCode();
  const expires = new Date(Date.now() + 10 * 60_000).toISOString();
  const { error } = await supabase.from("devices").insert({ pairing_hash: sha256(normalizeCode(code)), pairing_expires_at: expires });
  if (error) return NextResponse.json({ error: "Could not create a pairing code. Have the migrations been applied?" }, { status: 500 });
  return NextResponse.json({ code, expiresAt: expires });
}