import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { processJobs } from "@/lib/jobs/runner";
import { handlers } from "@/lib/jobs/handlers";

export const maxDuration = 60;

function authorized(request: Request, secret: string) {
  const got = Buffer.from(request.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

// Vercel Cron calls this with `Authorization: Bearer $CRON_SECRET`. Anyone else gets 401.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return NextResponse.json({ error: "CRON_SECRET is not configured (16+ characters)." }, { status: 503 });
  if (!authorized(request, secret)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ error: "SUPABASE_SERVICE_ROLE_KEY is not configured." }, { status: 503 });
  try {
    return NextResponse.json({ ok: true, ...(await processJobs(admin, handlers())) });
  } catch {
    return NextResponse.json({ error: "Job run failed." }, { status: 500 });
  }
}