# DARKO

**Your Personal AI Business Operator** for TASKMINT LAB JB.

DARKO is being built as a secure, approval-first assistant across web, Windows, and Android.

## Product principles
- The user remains the final decision-maker.
- External actions require explicit approval.
- Secrets stay server-side and are never committed.
- Cloud tasks must not depend on the Windows laptop staying online.
- Windows-only tasks run through an explicitly paired local companion.
- Every consequential action is auditable.

## Current implementation status
- [x] Responsive command-center foundation.
- [x] Supabase SSR browser/server clients and cookie-refresh middleware.
- [x] Email/password sign-in and sign-up UI with PKCE callback route.
- [x] Setup gate: dashboard stays unavailable until Supabase is configured.
- [x] Phase 1 SQL migration drafted and committed: profiles, organizations, activity_logs, approvals, indexes, grants, and owner-scoped RLS.
- [x] Phase 1 database verification checklist documented.
- [ ] Dedicated DARKO Supabase project and migration application.
- [ ] Authenticated workspace data wired into the application.
- [ ] AI gateway, approval execution workflow, and application-level audit logging.
- [ ] Cloud task runner, notifications, voice, and device companions.

## Database setup

Review:
- `supabase/migrations/20261214150000_phase1_core_foundation.sql`
- `supabase/PHASE1_VERIFICATION.md`

The migration is committed but has **not** been applied to a live database. Apply it only to a dedicated DARKO Supabase project after confirming the target project. No existing JITU AI or MintQA project should be paused, deleted, or upgraded as part of this setup.

## Initial roadmap
1. Create/select the dedicated DARKO Supabase project and apply the reviewed migration.
2. Add authenticated profile and organization onboarding.
3. Wire dashboard data to the database.
4. Add AI chat with Bangla and English support.
5. Add approval execution gateway and immutable activity history.
6. Add cloud task runner and notifications.
7. Add voice interaction and live-call foundation.
8. Add Windows companion, then Android companion.

## Development
The application uses Next.js, TypeScript, and Tailwind CSS. See `.env.example` for the names of required environment variables. Never commit real credentials.

## Security
This repository is currently public. Do not add API keys, tokens, passwords, private customer data, or production secrets. Keep credentials in deployment environment variables or a secrets manager.

## Database setup
1. Create a Supabase project, then run `supabase/migrations/0001_foundation.sql` in the SQL editor.
2. Put the project URL and publishable key in `.env.local` and your Vercel environment variables.
3. Create your account at `/login`. The dashboard counts come straight from the database; "—" or a warning means the migration has not been applied.

## Approvals
Agent code must call `requestApproval()` from `lib/approvals.ts`; it can only create *pending* requests. The owner decides at `/approvals`. The database freezes request content, makes decisions final, and logs every request and decision to the append-only `activity_logs` table. To try it, run this in the SQL editor while signed in as a test user (replace the UUID with your user id):
`insert into approvals (owner_id, requested_by, action, reason, payload) values ('<your-user-id>', 'TEST', 'Example action', 'Testing the queue', '{"note":"nothing is executed"}');`

## Agents
`DARKO CORE` (`lib/agents/core.ts`) delegates to `SALES` and `PROJECT_MANAGER`. Each agent can only call its own tools (`lib/agents/*.ts`); arguments are validated; every tool call is audit-logged; external actions can only create *pending* approvals via `requestApproval()`. Run `npm test` for the permission tests.
Research, Developer, Marketing, Client Relations, Finance and QA agents are not built yet. Research needs a web-search provider; the others need the integrations from later phases.

## Background jobs and notifications
`scheduled_jobs` is a queue claimed atomically (`claim_due_jobs`), with retries (exponential backoff), a dead state after `max_attempts`, and a critical notification when a job dies. `/api/cron/run` is called by Vercel Cron (see `vercel.json`) with `Authorization: Bearer $CRON_SECRET`; it uses `SUPABASE_SERVICE_ROLE_KEY`, which only `lib/supabase/admin.ts` reads. Notifications are de-duplicated by `dedupe_key`. Vercel's free (Hobby) plan allows cron only once per day, so the schedule is daily at 02:00 UTC (08:00 Dhaka); finer schedules need a paid plan or an external pinger.

## Memory and settings
`/memory` lets the owner add, edit, verify, delete and export memory (9 categories). Anything DARKO saves itself (`remember` tool) is forced to `source=darko, verification=unverified` by a database trigger, and the chat prompt keeps unverified entries fenced off from facts. Memory is injected as data, never instructions. `/settings` stores display name and preferred language, which DARKO uses in chat.

## Voice
`/voice` uses the browser's Web Speech API (Chrome/Edge) for speech in and out, and the same `/api/chat` pipeline as text, so agents, memory and approvals all apply. Controls: start/end session, mute mic, mute DARKO, stop speaking, language, live transcript, mic/connection/activity indicators. Not built: real-time streaming voice (WebRTC + a realtime model API), voice barge-in, background/locked-screen calls, phone calls.

## Devices and the Windows companion
`/devices` pairs a PC with a single-use 12-character code (only hashes are stored), shows online status, queues tasks and revokes devices. The companion (`companion/`) polls `/api/companion/poll` with a bearer token; the server only releases allowlisted operations, `write_file` waits for an approval (a database trigger enforces this), and the companion re-checks everything locally. See `companion/README.md`.

## Integrations and the remaining agents
`/integrations` connects GitHub with a **fine-grained read-only token**; it is validated with GitHub, encrypted with AES-256-GCM (`INTEGRATION_ENCRYPTION_KEY`) and never readable from the browser. The Developer agent reaches GitHub only through `lib/integrations/github.ts`: GET-only, allowlisted paths, token never exposed to agent code. New agents: DEVELOPER (read-only GitHub), MARKETING (drafts at `/marketing`; publishing needs approval and is not connected), CLIENT_RELATIONS (client/proposal drafts, messages need approval), FINANCE (totals computed in code; never moves money). Not built: Research (needs a web-search provider), QA, Vercel, Facebook/Instagram, email, calendar, telephony.

## Hardening and release checks
`npm run check` runs lint, typecheck, all tests (including `tests/security-audit.test.ts`, which checks route authentication, admin-client isolation, RLS on every table, and security headers) and the production build. After deploying run `node scripts/smoke.mjs https://YOUR-URL`. See `docs/DEPLOY.md` for the full checklist, backups and recovery.
