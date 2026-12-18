# DARKO deploy and recovery checklist

## 1. Supabase
1. Create a dedicated DARKO project in the organization you select. Do not reuse, pause, delete, or upgrade another project as a workaround; check the quoted cost before proceeding.
2. SQL editor: run `supabase/migrations/0001` to `0012` **in order**, one file at a time. Stop and read any error.
3. Auth settings: set the Site URL to your Vercel URL and add `https://YOUR-URL/auth/callback` as a redirect URL.
4. Copy: Project URL, publishable key, service role key (secret).

Before configuring production, also review `supabase/SECURITY_VERIFICATION.md` and complete the two-user isolation and approval/device tests on a dedicated test project.\n\n## 2. Vercel environment variables (Production)
| Name | Notes |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | public, safe in the browser |
| `SUPABASE_SERVICE_ROLE_KEY` | **secret**, server only |
| `OPENAI_API_KEY`, `OPENAI_MODEL` | **secret** key; pick a model your account supports |
| `CRON_SECRET` | 16+ random characters |
| `INTEGRATION_ENCRYPTION_KEY` | 64 hex chars: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. **Keep an offline copy**: losing it makes stored GitHub tokens unreadable (just reconnect) |

Never put a secret in a variable whose name starts with `NEXT_PUBLIC_` (a test fails the build check if you do in code).

## 3. Verify (after deploy)
1. `node scripts/smoke.mjs https://YOUR-URL` must print "All checks passed".
2. Create your account at `/login`, sign in. The dashboard must show numbers or "—", with no "Database not ready" banner.
3. Chat: send "hello" in `/chat`. Then ask "add a task: test". It must appear in `/tasks`.
4. Ask DARKO to draft outreach for a lead: a pending request must appear in `/approvals`, and nothing is sent.
5. `/notifications`: press "Enable daily deadline alerts".
6. `/voice` in Chrome: allow the microphone, say something in Bangla.
7. `/devices`: pair the ThinkPad (see `companion/README.md`), queue `ping`.

## 4. Backups and recovery
* Supabase **free plan has no point-in-time recovery**. Export regularly: Supabase dashboard, Database, Backups (if your plan has them), or `pg_dump` with the connection string. Export memory from `/memory` (JSON) any time.
* Code is in GitHub. A bad deploy: Vercel dashboard, Deployments, previous deployment, "Promote to Production" (instant rollback).
* Leaked key: rotate it in its provider, update Vercel, redeploy. Leaked device token: press Revoke on `/devices`. Leaked GitHub token: revoke it on github.com and press Disconnect.
* Migrations are forward-only. Test any new migration on a Supabase branch or a copy first.

## 5. Known limits (honest list)
* CSP allows inline scripts (Next.js requirement); a nonce-based CSP is future work.
* `npm audit` reports 2 findings tied to PostCSS inside Next.js (build-time CSS source maps). The only fix is Next 16 (a breaking upgrade). Plan the upgrade; low runtime risk for this app.
* Agents run inside your signed-in request. They have no approve/decide capability (a test enforces this), and background jobs use a separate service credential.
* No automated browser or accessibility scan has been run; accessibility was reviewed by hand (labels, focus outline, reduced motion, landmarks).
* Real-time voice, native Android, phone calls, Facebook/Instagram publishing, email, calendar, Vercel integration, Research and QA agents are not built.