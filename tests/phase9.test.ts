import { test } from "node:test";
import assert from "node:assert/strict";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isAllowedGithubPath, githubGet, type GithubDeps } from "../lib/integrations/github";
import { developerTools } from "../lib/agents/developer";
import { summarize } from "../lib/agents/finance";
import { SUB_AGENTS } from "../lib/agents/core";

test("GitHub gateway allows only read-only repo paths", () => {
  for (const ok of ["/user/repos?per_page=20&sort=updated", "/repos/jitu2323/darko", "/repos/a/b/commits?per_page=10", "/repos/a/b/contents/app/page.tsx?ref=main", "/repos/a/b/contents"])
    assert.equal(isAllowedGithubPath(ok), true, ok);
  for (const bad of ["/user", "/orgs/x/members", "/repos/a/b/git/refs", "/repos/a/b/contents/../../x", "/repos/a/b/actions/secrets", "//evil", "repos/a/b", "/repos/a/b/issues/1/comments", `/repos/a/b/contents/${"x".repeat(400)}`])
    assert.equal(isAllowedGithubPath(bad), false, bad);
});

function fakeDeps(status = 200, body: unknown = [{ ok: 1 }]) {
  const calls: { url: string; init: RequestInit }[] = [];
  const updates: Record<string, unknown>[] = [];
  const admin = {
    from: () => ({
      select: () => ({ eq: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { token_enc: "ENC" } }) }) }) }) }),
      update: (p: Record<string, unknown>) => { updates.push(p); return { eq: () => ({ eq: async () => ({}) }) }; },
    }),
  } as unknown as SupabaseClient;
  const deps: GithubDeps = {
    admin, decryptFn: (s) => (s === "ENC" ? "ghp_secret_token_value_123" : ""),
    fetchFn: (async (url: string, init: RequestInit) => { calls.push({ url, init }); return { status, ok: status < 400, json: async () => body }; }) as unknown as typeof fetch,
  };
  return { deps, calls, updates };
}

test("githubGet is GET-only, sends the decrypted token only to api.github.com", async () => {
  const { deps, calls } = fakeDeps();
  await githubGet("owner-1", "/repos/a/b/commits?per_page=10", deps);
  assert.equal(calls[0].init.method, "GET");
  assert.ok(calls[0].url.startsWith("https://api.github.com/"));
  assert.equal((calls[0].init.headers as Record<string, string>).Authorization, "Bearer ghp_secret_token_value_123");
  await assert.rejects(() => githubGet("owner-1", "/user", deps));
  assert.equal(calls.length, 1);
});

test("a rejected token marks the integration as error and the message never contains the token", async () => {
  const { deps, updates } = fakeDeps(401);
  await assert.rejects(() => githubGet("owner-1", "/repos/a/b", deps), (e: Error) => !e.message.includes("ghp_") && /rejected/.test(e.message));
  assert.equal(updates[0].status, "error");
});

test("developer tools refuse secret files and bad repo names before any request", async () => {
  const { deps, calls } = fakeDeps();
  const sb = { auth: { getUser: async () => ({ data: { user: { id: "owner-1" } } }) } } as unknown as SupabaseClient;
  const read = developerTools(deps).find((t) => t.name === "github_read_file")!;
  await assert.rejects(() => read.run({ supabase: sb, agent: "x" }, { repo: "a/b", path: ".env" }));
  await assert.rejects(() => read.run({ supabase: sb, agent: "x" }, { repo: "a/b", path: "config/id_rsa" }));
  await assert.rejects(() => read.run({ supabase: sb, agent: "x" }, { repo: "a/b/../c", path: "x" }));
  assert.equal(calls.length, 0);
  const commits = developerTools(deps).find((t) => t.name === "github_recent_commits")!;
  await assert.rejects(() => commits.run({ supabase: sb, agent: "x" }, { repo: "not a repo" }));
});

test("finance totals are computed in code", () => {
  const s = summarize([
    { kind: "income", amount: "1000.10", status: "paid", category: "web", occurred_on: "2026-12-01" },
    { kind: "income", amount: 500, status: "pending", category: "web", occurred_on: "2026-12-02" },
    { kind: "expense", amount: 200.05, status: "paid", category: "tools", occurred_on: "2026-12-03" },
    { kind: "expense", amount: 50, status: "pending", category: null, occurred_on: "2026-12-04" },
  ]);
  assert.equal(s.income_received, 1000.1);
  assert.equal(s.expenses_paid, 200.05);
  assert.equal(s.profit, 800.05);
  assert.equal(s.outstanding_income, 500);
  assert.equal(s.unpaid_expenses, 50);
  assert.deepEqual(s.top_expense_categories, [{ category: "tools", amount: 200.05 }]);
});

test("no agent has a tool that sends, publishes, pays or deploys", () => {
  const forbidden = /^(send|publish|post|pay|transfer|deploy|delete)_/;
  for (const a of Object.values(SUB_AGENTS)) for (const t of a.tools) assert.doesNotMatch(t.name, forbidden, `${a.name}.${t.name}`);
  assert.equal(Object.keys(SUB_AGENTS).length, 6);
});