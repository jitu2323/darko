import { test } from "node:test";
import assert from "node:assert/strict";
import { runAgent } from "../lib/agents/runner";
import { coreAgent } from "../lib/agents/core";
import { pmAgent } from "../lib/agents/pm";
import type { CompleteFn, Completion } from "../lib/ai/provider";
import type { TraceEntry } from "../lib/agents/types";
import type { SupabaseClient } from "@supabase/supabase-js";

const LEAD = "11111111-1111-1111-1111-111111111111";

function fakeSupabase() {
  const inserts: { table: string; row: Record<string, unknown> }[] = [];
  const sb = {
    from(table: string) {
      const b = {
        _row: null as Record<string, unknown> | null,
        insert(row: Record<string, unknown>) { inserts.push({ table, row }); b._row = row; return b; },
        select() { return b; },
        eq() { return b; },
        order() { return b; },
        limit() { return Promise.resolve({ data: [], error: null }); },
        single() { return Promise.resolve({ data: { id: "22222222-2222-2222-2222-222222222222" }, error: null }); },
        maybeSingle() { return Promise.resolve({ data: table === "leads" ? { id: LEAD, business_name: "Raindrop Cafe", contact: "owner@x.com" } : null, error: null }); },
        then(res: (v: unknown) => unknown) { return Promise.resolve({ data: null, error: null }).then(res); },
      };
      return b;
    },
  };
  return { sb: sb as unknown as SupabaseClient, inserts };
}

const call = (name: string, args: unknown, id = "c1"): Completion => ({
  content: null, tool_calls: [{ id, type: "function", function: { name, arguments: JSON.stringify(args) } }],
});
const scripted = (steps: Completion[]): CompleteFn => { let i = 0; return async () => steps[i++] ?? { content: "done" }; };

test("CORE delegates to SALES and outreach only creates a PENDING approval", async () => {
  const { sb, inserts } = fakeSupabase();
  const trace: TraceEntry[] = [];
  const out = await runAgent(coreAgent, { supabase: sb }, [{ role: "user", content: "draft outreach to Raindrop" }], scripted([
    call("delegate", { agent: "SALES", task: "send outreach" }),
    call("request_outreach_approval", { lead_id: LEAD, channel: "email", message: "Hello" }),
    { content: "Approval requested." },   // sales final
    { content: "Pending your approval." }, // core final
  ]), trace);
  assert.equal(out, "Pending your approval.");
  const approval = inserts.find((i) => i.table === "approvals");
  assert.ok(approval, "approval row created");
  assert.equal(approval!.row.status, "pending");
  assert.equal(approval!.row.requested_by, "SALES AGENT");
  assert.ok(trace.some((t) => t.tool === "request_outreach_approval" && t.ok));
});

test("an agent cannot call another agent's tool", async () => {
  const { sb, inserts } = fakeSupabase();
  const trace: TraceEntry[] = [];
  await runAgent(pmAgent, { supabase: sb }, [{ role: "user", content: "x" }], scripted([
    call("request_outreach_approval", { lead_id: LEAD, channel: "email", message: "Hi" }),
    { content: "ok" },
  ]), trace);
  assert.equal(inserts.some((i) => i.table === "approvals"), false);
  assert.equal(trace[0].ok, false);
});

test("invalid arguments and bad JSON are rejected, not executed", async () => {
  const { sb, inserts } = fakeSupabase();
  const trace: TraceEntry[] = [];
  await runAgent(pmAgent, { supabase: sb }, [{ role: "user", content: "x" }], scripted([
    call("update_task_status", { task_id: "not-a-uuid", status: "completed" }, "a"),
    { content: null, tool_calls: [{ id: "b", type: "function", function: { name: "create_task", arguments: "{oops" } }] },
    { content: "done" },
  ]), trace);
  assert.deepEqual(trace.map((t) => t.ok), [false, false]);
  assert.equal(inserts.filter((i) => i.table === "tasks").length, 0);
});

test("every tool call is audit-logged", async () => {
  const { sb, inserts } = fakeSupabase();
  await runAgent(pmAgent, { supabase: sb }, [{ role: "user", content: "x" }], scripted([call("create_task", { title: "Call client" }), { content: "ok" }]), []);
  assert.ok(inserts.some((i) => i.table === "activity_logs" && i.row.event === "tool.call"));
  assert.ok(inserts.some((i) => i.table === "tasks"));
});

test("step limit stops a runaway loop", async () => {
  const { sb } = fakeSupabase();
  const loop: CompleteFn = async () => call("list_projects", {});
  const out = await runAgent(pmAgent, { supabase: sb }, [{ role: "user", content: "x" }], loop, []);
  assert.match(out, /step limit/);
});