// Post-deploy smoke test:  node scripts/smoke.mjs https://your-darko.vercel.app
// Checks that protected things are protected and security headers are present. It needs no login or keys.
const base = (process.argv[2] ?? "").replace(/\/$/, "");
if (!/^https?:\/\//.test(base)) { console.error("Usage: node scripts/smoke.mjs <base-url>"); process.exit(2); }

let failed = 0;
const check = (name, ok, detail = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : "  -> " + detail}`); if (!ok) failed++; };
const get = (path, init = {}) => fetch(base + path, { redirect: "manual", ...init });

const home = await get("/");
check("dashboard redirects anonymous visitors", [302, 303, 307, 308].includes(home.status), `status ${home.status}`);
for (const h of ["content-security-policy", "x-frame-options", "x-content-type-options", "strict-transport-security", "referrer-policy", "permissions-policy"])
  check(`header ${h}`, !!home.headers.get(h) || (base.startsWith("http://") && h === "strict-transport-security"), "missing");
check("x-powered-by hidden", !home.headers.get("x-powered-by"));

for (const [method, path] of [["POST", "/api/chat"], ["POST", "/api/approvals/00000000-0000-0000-0000-000000000000"], ["POST", "/api/devices/pair"], ["POST", "/api/integrations/github"]]) {
  const r = await get(path, { method, headers: { "content-type": "application/json" }, body: "{}" });
  check(`${method} ${path} rejects anonymous`, [401, 307, 302, 303, 503].includes(r.status) && r.status !== 200, `status ${r.status}`);
}
const cron = await get("/api/cron/run");
check("cron endpoint rejects missing secret", [401, 503].includes(cron.status), `status ${cron.status}`);
const cron2 = await get("/api/cron/run", { headers: { authorization: "Bearer wrong-wrong-wrong-wrong" } });
check("cron endpoint rejects a wrong secret", [401, 503].includes(cron2.status), `status ${cron2.status}`);
const poll = await get("/api/companion/poll");
check("companion poll rejects missing token", [401, 503].includes(poll.status), `status ${poll.status}`);
const bad = await get("/api/companion/poll", { headers: { authorization: "Bearer " + "x".repeat(43) } });
check("companion poll rejects an unknown token", [401, 503].includes(bad.status), `status ${bad.status}`);
const reg = await get("/api/companion/register", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code: "AAAA-AAAA-AAAA" }) });
check("pairing rejects a wrong code", [400, 429, 503].includes(reg.status), `status ${reg.status}`);

console.log(failed ? `\n${failed} check(s) FAILED` : "\nAll checks passed");
process.exit(failed ? 1 : 0);