import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type QueueJob = {
  id: string;
  organization_id: string;
  owner_id: string;
  job_type: string;
  dedupe_key: string;
  payload: Record<string, unknown>;
};

function authorized(request: NextRequest, secret: string) {
  const supplied = request.headers.get("authorization") || "";
  const expected = Buffer.from("Bearer " + secret);
  const actual = Buffer.from(supplied);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!cronSecret || !supabaseUrl || !serviceRoleKey) {
    return NextResponse.json({ error: "Cron worker is not configured." }, { status: 503 });
  }
  if (!authorized(request, cronSecret)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const supabase = createSupabaseClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { error: cleanupError } = await supabase.rpc("cleanup_api_rate_limits");
  if (cleanupError) {
    return NextResponse.json({ error: "Could not clean expired rate-limit counters." }, { status: 500 });
  }

  const { error: enqueueError } = await supabase.rpc("enqueue_task_deadline_jobs");
  if (enqueueError) {
    return NextResponse.json({ error: "Could not enqueue deadline reminders." }, { status: 500 });
  }

  const { data: claimed, error: claimError } = await supabase.rpc("claim_due_jobs", { p_limit: 10 });
  if (claimError) {
    return NextResponse.json({ error: "Could not claim scheduled jobs." }, { status: 500 });
  }

  const jobs = (claimed || []) as QueueJob[];
  let completed = 0;
  let retriedOrFailed = 0;

  for (const job of jobs) {
    if (job.job_type !== "notification.task_deadline") {
      await supabase.rpc("settle_job", {
        p_job_id: job.id,
        p_success: false,
        p_error: "Unsupported job type.",
      });
      retriedOrFailed += 1;
      continue;
    }

    const taskId = typeof job.payload?.task_id === "string" ? job.payload.task_id : "";
    if (!taskId) {
      await supabase.rpc("settle_job", {
        p_job_id: job.id,
        p_success: false,
        p_error: "Task ID is missing from the job payload.",
      });
      retriedOrFailed += 1;
      continue;
    }

    const { data: task, error: taskError } = await supabase
      .from("tasks")
      .select("id, title, due_date, status, organization_id")
      .eq("id", taskId)
      .eq("organization_id", job.organization_id)
      .maybeSingle();

    if (taskError) {
      await supabase.rpc("settle_job", {
        p_job_id: job.id,
        p_success: false,
        p_error: "Could not verify the current task state.",
      });
      retriedOrFailed += 1;
      continue;
    }

    // A task completed or moved to a later date after enqueueing: safely discard stale reminder.
    if (!task || task.status === "done" || !task.due_date) {
      await supabase.rpc("settle_job", { p_job_id: job.id, p_success: true });
      completed += 1;
      continue;
    }

    const queuedDueDate = typeof job.payload?.due_date === "string" ? job.payload.due_date : "";
    if (queuedDueDate && queuedDueDate !== task.due_date) {
      await supabase.rpc("settle_job", { p_job_id: job.id, p_success: true });
      completed += 1;
      continue;
    }

    const todayDhaka = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Dhaka",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
    const [year, month, day] = todayDhaka.split("-").map(Number);
    const tomorrowDhaka = new Date(Date.UTC(year, month - 1, day + 1)).toISOString().slice(0, 10);
    if (task.due_date > tomorrowDhaka) {
      await supabase.rpc("settle_job", { p_job_id: job.id, p_success: true });
      completed += 1;
      continue;
    }

    const overdue = task.due_date < todayDhaka;
    const notificationType = overdue ? "task_overdue" : "task_due_soon";
    const title = overdue ? "Task overdue" : "Task due soon";
    const body = '"' + task.title + '" is ' + (overdue ? "past its due date (" : "due on ") + task.due_date + ").";

    const { error: notificationError } = await supabase
      .from("notifications")
      .upsert({
        organization_id: job.organization_id,
        owner_id: job.owner_id,
        notification_type: notificationType,
        title,
        body,
        href: "/tasks",
        dedupe_key: job.dedupe_key,
      }, { onConflict: "dedupe_key", ignoreDuplicates: true });

    if (notificationError) {
      await supabase.rpc("settle_job", {
        p_job_id: job.id,
        p_success: false,
        p_error: "Could not store the in-app notification.",
      });
      retriedOrFailed += 1;
      continue;
    }

    const { error: settleError } = await supabase.rpc("settle_job", {
      p_job_id: job.id,
      p_success: true,
    });
    if (settleError) {
      retriedOrFailed += 1;
      continue;
    }
    completed += 1;
  }

  return NextResponse.json({
    ok: true,
    enqueued: "daily deadline scan complete",
    claimed: jobs.length,
    completed,
    retriedOrFailed,
  });
}
