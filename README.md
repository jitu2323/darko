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
- [x] Responsive command-center foundation and Supabase authentication UI.
- [x] Owner-scoped onboarding and dashboard foundation.
- [x] Phase 3 approve/reject workflow with database-stamped reviewer/time and transaction-bound audit events.
- [x] Phase 4 projects, tasks, leads, clients, proposals, and manual BDT finance ledger.
- [x] Phase 5 authenticated, draft-only AI gateway with DARKO CORE, Sales Agent, and Project Manager.
- [x] Phase 6 private notifications, Dhaka-time daily deadline scan, atomic job claiming, and daily bounded retry handling (three attempts maximum).
- [x] Phase 7 opt-in browser speech input, editable transcript, and spoken AI responses.
- [x] Phase 8 local-only Windows companion prototype with one-time browser pairing and local console approval for a single safe action.
- [x] Phase 9 integration readiness registry and dashboard for GitHub, Vercel, Google Workspace, Meta, and email.
- [x] Phase 10 baseline security headers, database-backed per-user AI chat rate limits, and scheduled counter cleanup.
- [ ] Configure the AI provider and server-side cron secrets.
- [ ] Apply database migrations to a dedicated DARKO Supabase project.
- [ ] Live two-account RLS, approval, workspace CRUD, and cron tests.
- [ ] Approval execution gateway; approved actions are not executed yet.
- [ ] External email, SMS, WhatsApp, Meta, and calendar delivery integrations.

## Database setup

Review:
- `supabase/migrations/20261214150000_phase1_core_foundation.sql`
- `supabase/migrations/20261215150000_phase6_cloud_notifications.sql`
- `supabase/migrations/20261215180000_phase10_security_hardening.sql`
- `supabase/PHASE1_VERIFICATION.md`

Migrations are committed but have **not** been applied to a live database. Apply them only to a dedicated DARKO Supabase project, in chronological order, after confirming the target project. Do not pause, delete, or upgrade JITU AI or MintQA.

## Server environment

- `DARKO_LLM_BASE_URL`, `DARKO_LLM_API_KEY`, `DARKO_LLM_MODEL`: optional OpenAI-compatible AI provider configuration.
- `SUPABASE_SERVICE_ROLE_KEY`: server-only Supabase service-role key for the cron worker.
- `CRON_SECRET`: long random secret used to authorize the scheduled worker.

Never add these secrets to browser code, `NEXT_PUBLIC_*` variables, GitHub, or client-side settings. Configure them only in the deployment's encrypted environment-variable settings. The scheduled worker is defined in `vercel.json` for 09:00 UTC (15:00 Asia/Dhaka). Vercel Cron runs only on a Production deployment; this schedule is not active until an approved production deployment is made. Preview deployments do not run the scheduled job.

## Phase 6 scope and limits

The worker scans for tasks due today/tomorrow or overdue using the Asia/Dhaka calendar date. It creates private in-app notifications. Jobs are claimed atomically and retried after one day and then two days, with a maximum of three attempts. Duplicate deadline jobs/notifications are suppressed by unique keys.

This phase does **not** send email, SMS, WhatsApp, or push notifications. It does not execute AI agent actions. Vercel cron and database behaviour must be tested after the dedicated DARKO database and secrets are configured.

## Phase 7 scope and limits

The browser voice page uses the browser Speech Recognition and Speech Synthesis APIs. The microphone starts only after the user clicks Start, the transcript can be edited before sending, and the app does not store raw audio. Browser speech recognition may send audio to the browser's speech provider; this is disclosed in the UI. Voice requests use the same authenticated, draft-only AI endpoint and cannot execute external actions. Microphone behaviour and Bangla speech quality still require testing in Chrome/Edge on the user's device.

## Phase 8 scope and limits

The Windows companion is a Python 3 standard-library prototype that binds only to loopback. It supports one action: opening a public HTTPS URL after the owner types `YES` in the local terminal. Pairing uses a one-time six-digit code and an in-memory token; the browser holds the token only in component memory. It does not run shell commands, access files, record devices, poll cloud services, auto-start, or run in the background. The owner must test it on the ThinkPad; the browser may require Local Network Access permission. This is not yet the cloud-connected remote companion described in the long-term roadmap.

## Phase 9 scope and limits

Phase 9 currently provides a readiness dashboard and environment-variable naming for the intended providers. It does not yet perform OAuth, store provider tokens, or make API calls. Provider app registration, redirect URLs, consent screens, encryption key management, and permission review are required before any provider can be connected. Credentials being present is not treated as an active connection.

## Phase 10 scope and limits

The app now sets baseline security response headers and the AI chat endpoint uses a per-user, per-minute database rate limit (20 requests/minute). The limit fails closed if the Phase 10 migration is not installed. Old rate-limit counters are removed by the scheduled worker. These controls do not replace a full penetration test, provider-specific OAuth review, secret rotation, backups, or live two-account RLS tests.

## Roadmap

1. Dedicated DARKO Supabase project, migrations, and live security verification.
2. Authentication and owner-scoped onboarding/dashboard.
3. Approval workflow and transactional audit events.
4. Business workspace.
5. AI agent framework.
6. Cloud task runner, retries, and in-app notifications.
7. Browser voice interaction.
8. Windows companion, then Android companion.
9. GitHub, Vercel, email, calendar, and Meta integrations.
10. Security hardening, monitoring, backups, and end-to-end verification.

## Development

The application uses Next.js, TypeScript, and Tailwind CSS. See `.env.example` for environment variable names. Never commit real credentials.

## Security

This repository is public. Do not add API keys, tokens, passwords, private customer data, or production secrets. Keep credentials in deployment environment variables or a secrets manager.
