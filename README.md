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
- [ ] Dedicated DARKO Supabase project, schema, and RLS policies.
- [ ] Authenticated workspace data, AI gateway, approval queue, and activity log.
- [ ] Cloud task runner, notifications, voice, and device companions.

## Initial roadmap
1. Finish Supabase project setup, database schema, and owner-scoped RLS.
2. Add authenticated user profile and workspace data.
3. Add AI chat with Bangla and English support.
4. Add approval queue and immutable activity history.
5. Add cloud task runner and notifications.
6. Add voice interaction and live-call foundation.
7. Add Windows companion, then Android companion.

## Development
The application uses Next.js, TypeScript, and Tailwind CSS. See `.env.example` for the names of required environment variables. Never commit real credentials.

## Security
This repository is currently public. Do not add API keys, tokens, passwords, private customer data, or production secrets. Keep credentials in deployment environment variables or a secrets manager.
