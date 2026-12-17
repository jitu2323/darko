import type { SupabaseClient } from "@supabase/supabase-js";

export type Job = { id: string; owner_id: string; kind: string; payload: Record<string, unknown>; attempts: number; max_attempts: number };
export type Handler = (sb: SupabaseClient, job: Job) => Promise<void>;
export type RunSummary = { claimed: number; succeeded: number; retried: number; dead: number };

const DUPLICATE = "23505";

/** Insert a notification; a duplicate dedupe_key counts as success (idempotent). */
export async function notify(sb: SupabaseClient, n: { owner_id: string; kind: string; priority?: string; title: string; body?: string; link?: string; dedupe_key?: string }) {
  const { error } = await sb.from("notifications").insert({ priority: "normal", ...n });
  if (error && error.code !== DUPLICATE) throw new Error("Could not create notification");
}

const clip = (s: string) => s.replace(/\s+/g, " ").slice(0, 300);

export async function processJobs(sb: SupabaseClient, handlers: Record<string, Handler>, now = new Date(), max = 10): Promise<RunSummary> {
  const sum: RunSummary = { claimed: 0, succeeded: 0, retried: 0, dead: 0 };
  const { data, error } = await sb.rpc("claim_due_jobs", { max_jobs: max });
  if (error) throw new Error("Could not claim jobs");
  const jobs = (data ?? []) as Job[];
  sum.claimed = jobs.length;

  for (const job of jobs) {
    try {
      const handler = handlers[job.kind];
      if (!handler) throw new Error(`No handler for job kind "${job.kind}"`);
      await handler(sb, job);
      await sb.from("scheduled_jobs").update({ status: "succeeded", last_error: null, updated_at: now.toISOString() }).eq("id", job.id);
      sum.succeeded++;
    } catch (e) {
      const message = clip(e instanceof Error ? e.message : "Job failed");
      if (job.attempts >= job.max_attempts) {
        await sb.from("scheduled_jobs").update({ status: "dead", last_error: message, updated_at: now.toISOString() }).eq("id", job.id);
        await notify(sb, { owner_id: job.owner_id, kind: "job_failed", priority: "critical", title: `A background job failed permanently (${job.kind})`, body: message, link: "/notifications", dedupe_key: `job_dead:${job.id}` }).catch(() => {});
        sum.dead++;
      } else {
        const retryAt = new Date(now.getTime() + 2 ** job.attempts * 60_000).toISOString(); // exponential backoff
        await sb.from("scheduled_jobs").update({ status: "queued", run_at: retryAt, last_error: message, updated_at: now.toISOString() }).eq("id", job.id);
        sum.retried++;
      }
    }
  }
  return sum;
}