import type { SupabaseClient } from "@supabase/supabase-js";
import { notify, type Handler, type Job } from "./runner";

const DUPLICATE = "23505";
const iso = (d: Date) => d.toISOString().slice(0, 10);

const reminder: Handler = async (sb, job) => {
  const p = job.payload;
  const title = typeof p.title === "string" && p.title.trim() ? p.title.trim().slice(0, 200) : null;
  if (!title) throw new Error("Reminder has no title");
  await notify(sb, {
    owner_id: job.owner_id, kind: "reminder", title,
    body: typeof p.body === "string" ? p.body.slice(0, 1000) : undefined,
    link: typeof p.link === "string" && p.link.startsWith("/") ? p.link : undefined,
    dedupe_key: `job:${job.id}`,
  });
};

/** Notifies about active projects that are overdue or due within 3 days, then schedules itself for tomorrow. */
export const deadlineScan = (today = new Date()): Handler => async (sb: SupabaseClient, job: Job) => {
  const horizon = new Date(today.getTime() + 3 * 86_400_000);
  const { data, error } = await sb.from("projects").select("id,name,due_date")
    .eq("owner_id", job.owner_id).eq("status", "active").not("due_date", "is", null).lte("due_date", iso(horizon));
  if (error) throw new Error("Could not read projects");
  const todayStr = iso(today);
  for (const p of data ?? []) {
    const overdue = p.due_date < todayStr;
    await notify(sb, {
      owner_id: job.owner_id, kind: "deadline", priority: overdue ? "high" : "normal",
      title: overdue ? `Overdue: ${p.name}` : `Due soon: ${p.name}`,
      body: `Due date ${p.due_date}`, link: "/projects",
      dedupe_key: `deadline:${p.id}:${p.due_date}:${todayStr}`, // at most one alert per project per day
    });
  }
  const next = new Date(today.getTime() + 86_400_000);
  const { error: e2 } = await sb.from("scheduled_jobs").insert({
    owner_id: job.owner_id, kind: "deadline_scan", run_at: `${iso(next)}T02:00:00Z`, idempotency_key: `deadline_scan:${iso(next)}`,
  });
  if (e2 && e2.code !== DUPLICATE) throw new Error("Could not schedule the next scan");
};

export const handlers = (): Record<string, Handler> => ({ reminder, deadline_scan: deadlineScan() });