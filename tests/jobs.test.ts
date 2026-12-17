import { test } from "node:test";
import assert from "node:assert/strict";
import { processJobs, type Job } from "../lib/jobs/runner";
import type { SupabaseClient } from "@supabase/supabase-js";

function fake(jobs: Job[]) {
  const updates: { table: string; patch: Record<string, unknown>; id?: unknown }[] = [];
  const inserts: { table: string; row: Record<string, unknown> }[] = [];
  const sb = {
    rpc: async () => ({ data: jobs, error: null }),
    from(table: string) {
      return {
        update(patch: Record<string, unknown>) {
          const rec = { table, patch } as { table: string; patch: Record<string, unknown>; id?: unknown };
          updates.push(rec);
          return { eq(_c: string, v: unknown) { rec.id = v; return Promise.resolve({ error: null }); } };
        },
        insert(row: Record<string, unknown>) { inserts.push({ table, row }); return Promise.resolve({ error: null }); },
      };
    },
  } as unknown as SupabaseClient;
  return { sb, updates, inserts };
}
const job = (over: Partial<Job> = {}): Job => ({ id: "j1", owner_id: "o1", kind: "reminder", payload: {}, attempts: 1, max_attempts: 3, ...over });
const NOW = new Date("2026-12-15T00:00:00Z");

test("success marks the job succeeded", async () => {
  const { sb, updates } = fake([job()]);
  const r = await processJobs(sb, { reminder: async () => {} }, NOW);
  assert.deepEqual(r, { claimed: 1, succeeded: 1, retried: 0, dead: 0 });
  assert.equal(updates[0].patch.status, "succeeded");
});

test("failure re-queues with exponential backoff", async () => {
  const { sb, updates } = fake([job({ attempts: 2 })]);
  const r = await processJobs(sb, { reminder: async () => { throw new Error("boom"); } }, NOW);
  assert.equal(r.retried, 1);
  assert.equal(updates[0].patch.status, "queued");
  assert.equal(updates[0].patch.run_at, new Date(NOW.getTime() + 4 * 60_000).toISOString());
  assert.equal(updates[0].patch.last_error, "boom");
});

test("out of attempts becomes dead and raises a critical notification", async () => {
  const { sb, updates, inserts } = fake([job({ attempts: 3 })]);
  const r = await processJobs(sb, { reminder: async () => { throw new Error("nope"); } }, NOW);
  assert.equal(r.dead, 1);
  assert.equal(updates[0].patch.status, "dead");
  assert.equal(inserts[0].table, "notifications");
  assert.equal(inserts[0].row.priority, "critical");
});

test("unknown job kind fails safely instead of running anything", async () => {
  const { sb, updates } = fake([job({ kind: "rm_rf", attempts: 1 })]);
  const r = await processJobs(sb, { reminder: async () => {} }, NOW);
  assert.equal(r.retried, 1);
  assert.match(String(updates[0].patch.last_error), /No handler/);
});