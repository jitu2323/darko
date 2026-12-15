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
- [x] Activity history and approval queue.
- [x] Phase 3 approve/reject workflow with compare-and-set updates, database-stamped reviewer/time, and transaction-bound audit events.
- [x] Phase 4 projects, tasks, leads, clients, proposals, and manual BDT finance ledger UI/actions.
- [x] Owner-scoped RLS policies and least-privilege grants drafted for workspace tables.
- [x] Phase 5 agent registry (DARKO CORE, Sales Agent, Project Manager) and authenticated, draft-only AI chat gateway.
- [ ] Configure a server-side OpenAI-compatible model endpoint, key, and model before AI chat can respond.
- [ ] Dedicated DARKO Supabase project and migration application.
- [ ] Live two-account RLS, approval, and workspace CRUD tests.
- [ ] Approval execution gateway (approved actions are not executed yet).
- [ ] Cloud task runner, notifications, voice, and device companions.

## Database setup

Review:
- `supabase/migrations/20261214150000_phase1_core_foundation.sql`
- `supabase/PHASE1_VERIFICATION.md`

The migration is committed but has **not** been applied to a live database. It must be applied only to a dedicated DARKO Supabase project after confirming the target project. No existing JITU AI or MintQA project should be paused, deleted, or upgraded as part of this setup.

## AI provider setup

The AI chat gateway is disabled until all three server-side environment variables are configured:
- `DARKO_LLM_BASE_URL` — HTTPS base URL for an OpenAI-compatible `/chat/completions` endpoint.
- `DARKO_LLM_API_KEY` — provider key; server-side only.
- `DARKO_LLM_MODEL` — provider model identifier.

No provider call is made without these values. Chat history is currently held only in the browser session. The agents have no external tools and cannot execute actions.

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
