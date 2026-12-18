import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = join(__dirname, "..");
function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (["node_modules", ".next", ".git"].includes(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
}
const files = walk(ROOT).filter((f) => /\.(ts|tsx)$/.test(f));
const rel = (f: string) => relative(ROOT, f).split("\\").join("/");
const read = (f: string) => readFileSync(f, "utf8");

test("every API route authenticates (session, device token, cron secret, or pairing code)", () => {
  const PUBLIC_OK = new Set(["app/api/health/route.ts"]);
  const routes = files.filter((f) => /app\/api\/.*route\.ts$/.test(rel(f).replace(/^/, "")) || rel(f).startsWith("app/api/") && rel(f).endsWith("route.ts"));
  assert.ok(routes.length >= 10, "found the API routes");
  for (const f of routes) {
    const src = read(f), r = rel(f);
    if (PUBLIC_OK.has(r)) continue;
    const ok = /auth\.getUser\(\)/.test(src) || /authenticateDevice\(/.test(src) || /CRON_SECRET/.test(src) || (/companion\/register/.test(r) && /pairing_hash/.test(src) && /check_rate_limit/.test(src));
    assert.ok(ok, `${r} has no authentication check`);
  }
});

test("the service-role client is only imported by server routes, jobs, and the GitHub gateway", () => {
  const ALLOWED = /^(app\/api\/(cron|companion|integrations)\/.*route\.ts|lib\/jobs\/.*|lib\/integrations\/github\.ts|lib\/supabase\/admin\.ts)$/;
  for (const f of files) {
    const r = rel(f);
    if (r.startsWith("tests/")) continue;
    if (/supabase\/admin/.test(read(f)) || /createAdminClient/.test(read(f))) assert.match(r, ALLOWED, `${r} must not use the admin client`);
  }
});

test("client components never import server secrets, crypto, or the admin client", () => {
  for (const f of files) {
    const src = read(f);
    if (!/^\s*["']use client["']/.test(src)) continue;
    assert.doesNotMatch(src, /supabase\/admin|lib\/crypto|SUPABASE_SERVICE_ROLE_KEY|OPENAI_API_KEY|CRON_SECRET|INTEGRATION_ENCRYPTION_KEY/, `${rel(f)} is a client component`);
  }
});

test("no secret is exposed through a NEXT_PUBLIC_ variable", () => {
  for (const f of [...files, join(ROOT, ".env.example")]) {
    const src = read(f);
    assert.doesNotMatch(src, /NEXT_PUBLIC_[A-Z_]*(SECRET|SERVICE|PRIVATE|ENCRYPTION|OPENAI)/, rel(f));
  }
});

test("agents can never decide approvals or touch secrets directly", () => {
  for (const f of files.filter((x) => rel(x).startsWith("lib/agents/"))) {
    const src = read(f);
    assert.doesNotMatch(src, /from\(\s*["']approvals["']\s*\)/, `${rel(f)} must only use requestApproval()`);
    assert.doesNotMatch(src, /supabase\/admin|lib\/crypto|process\.env/, `${rel(f)} must not read secrets`);
  }
});

test("every table created in a migration has row level security enabled", () => {
  const dir = join(ROOT, "supabase/migrations");
  const sql = readdirSync(dir).filter((n) => n.endsWith(".sql")).map((n) => readFileSync(join(dir, n), "utf8")).join("\n");
  const tables = [...sql.matchAll(/create table public\.(\w+)/g)].map((m) => m[1]);
  assert.ok(tables.length >= 15);
  for (const t of tables) assert.match(sql, new RegExp(`alter table public\\.${t} enable row level security`), `${t} has no RLS`);
});

test("security headers are configured", () => {
  const cfg = read(join(ROOT, "next.config.ts"));
  for (const h of ["Content-Security-Policy", "X-Frame-Options", "X-Content-Type-Options", "Strict-Transport-Security", "Referrer-Policy", "Permissions-Policy", "frame-ancestors 'none'"]) assert.ok(cfg.includes(h), h);
});

test("no hard-coded secrets in source", () => {
  for (const f of files) assert.doesNotMatch(read(f), /(sk-[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|eyJ[A-Za-z0-9_-]{30,}\.[A-Za-z0-9_-]{30,})/, rel(f));
});

test("privileged SECURITY DEFINER functions are not exposed as public RPCs", () => {
  const dir = join(ROOT, "supabase/migrations");
  const sql = readdirSync(dir).filter((n) => n.endsWith(".sql")).map((n) => readFileSync(join(dir, n), "utf8")).join("\n");
  for (const fn of [
    "handle_new_user", "approvals_log", "approvals_log_request",
    "claim_due_jobs", "device_tasks_release", "content_drafts_sync",
    "check_rate_limit", "enforce_owner_relationships",
  ]) {
    assert.match(sql, new RegExp(`revoke all on function public\\.${fn}\\(`, "i"), `${fn} must have an explicit execute revoke`);
  }
});

test("owner-linked records have database-enforced same-owner relationships", () => {
  const sql = readFileSync(join(ROOT, "supabase/migrations/0010_owner_relationships.sql"), "utf8");
  for (const trigger of [
    "tasks_owner_relationships_trg",
    "proposals_owner_relationships_trg",
    "transactions_owner_relationships_trg",
    "messages_owner_relationships_trg",
    "device_tasks_owner_relationships_trg",
  ]) {
    assert.ok(sql.includes(trigger), `${trigger} must exist`);
  }
  assert.match(sql, /revoke all on function public\.enforce_owner_relationships\(\)/i);
});


test("write_file approvals are bound to the exact device, path and payload", () => {
  const sql = readFileSync(join(ROOT, "supabase/migrations/0012_bind_device_write_approval.sql"), "utf8");
  for (const required of [
    "a.owner_id = new.owner_id",
    "a.status = 'pending'",
    "a.action = 'Write a file on ' || d.name",
    "a.target_resource = d.name || ': ' || (new.params ->> 'path')",
    "a.payload = jsonb_build_object('op', new.op, 'params', new.params)",
    "read-only device tasks must not reference an approval",
  ]) assert.ok(sql.includes(required), required);
});
