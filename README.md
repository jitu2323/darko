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

## Initial roadmap
1. Web foundation: dashboard, navigation, responsive layout.
2. Authentication and user-owned workspace.
3. AI chat with Bangla and English support.
4. Approval queue and activity log.
5. Cloud task runner and notifications.
6. Voice interaction and live-call foundation.
7. Windows companion, then Android companion.

## Development
The application uses Next.js, TypeScript, and Tailwind CSS. See `.env.example` for the names of required environment variables. Never commit real credentials.

## Security
This repository is currently public. Do not add API keys, tokens, passwords, private customer data, or production secrets. Keep credentials in deployment environment variables or a secrets manager.
