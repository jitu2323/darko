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
- [x] Authenticated profile and single-owner workspace onboarding wired to the Phase 1 schema.\n- [x] Dashboard reads the signed-in owner's workspace, pending approval count, and recent activity.\n- [x] Read-only activity history and approval queue pages.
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
