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
- [x] Phase 1 SQL migration drafted: profiles, organizations, activity_logs, approvals, indexes, grants, and owner-scoped RLS.
- [x] Phase 1 database verification checklist documented.
- [x] Authenticated profile and single-owner workspace onboarding wired to the Phase 1 schema.
- [x] Dashboard reads the signed-in owner's workspace, pending approval count, and recent activity.
- [x] Read-only activity history page.
- [x] Phase 3 approval decisions: owner-scoped approve/reject, compare-and-set update, database-stamped reviewer/time, and transaction-bound audit event.
- [ ] Dedicated DARKO Supabase project and migration application.
- [ ] Live two-account RLS and approval workflow tests.
- [ ] AI gateway and approval execution gateway (approved actions are not executed yet).
- [ ] Workspace modules, cloud task runner, notifications, voice, and device companions.

## Database setup

Review:
- `supabase/migrations/20261214150000_phase1_core_foundation.sql`
- `supabase/PHASE1_VERIFICATION.md`

The migration is committed but has **not** been applied to a live database. It must be applied only to a dedicated DARKO Supabase project after confirming the target project. No existing JITU AI or MintQA project should be paused, deleted, or upgraded as part of this setup.

## Roadmap

1. Dedicated DARKO Supabase project, migration, and live security verification.
2. Authentication and owner-scoped onboarding/dashboard.
3. Approval workflow and transactional audit events.
4. Projects, tasks, leads, clients, proposals, and finance workspace.
5. AI agent framework with approval-only tool access.
6. Cloud task runner, retries, and notifications.
7. Browser voice interaction.
8. Windows companion, then Android companion.
9. GitHub, Vercel, email, calendar, and Meta integrations.
10. Security hardening, monitoring, backups, and end-to-end verification.

## Development

The application uses Next.js, TypeScript, and Tailwind CSS. See `.env.example` for required environment variable names. Never commit real credentials.

## Security

This repository is public. Do not add API keys, tokens, passwords, private customer data, or production secrets. Keep credentials in deployment environment variables or a secrets manager.
