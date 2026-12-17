import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Owner turns on the daily deadline scan. Uses the owner's session + RLS; no service key.
export async function POST() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  const today = new Date().toISOString().slice(0, 10);
  const { error } = await supabase.from("scheduled_jobs").insert({ kind: "deadline_scan", idempotency_key: `deadline_scan:${today}` });
  if (error && error.code !== "23505") return NextResponse.json({ error: "Could not schedule. Have the migrations been applied?" }, { status: 500 });
  return NextResponse.json({ ok: true, alreadyScheduled: error?.code === "23505" });
}