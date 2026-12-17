# DARKO

**Personal AI assistant and operating workspace** — approval-first, designed for cloud, Windows and Android.

## Product principles

- DARKO supports personal and work tasks, not only agency operations.
- The owner remains the final decision-maker for consequential external actions.
- Secrets remain server-side and are never committed.
- Cloud jobs must not depend on the Windows laptop staying online.
- Windows-only tasks run through a paired local companion.
- Consequential actions are auditable; pending approval is never described as completed.

## Verified implementation status

### Implemented in the current repository

- Next.js dashboard foundation, navigation and responsive pages.
- Supabase SSR auth scaffolding, login/signup, callback and setup gate.
- AI chat endpoint with conversation history and a configurable OpenAI-compatible provider.
- Agent runner with specialist agents for sales, project management, developer (read-only GitHub), marketing drafts, client relations and finance summaries.
- Approval request/decision workflow with database-enforced immutable request content.
- Owner-scoped tables and RLS migrations for workspace data, chat, approvals, jobs, memory, devices and integrations.
- Scheduled job queue, notifications and cron endpoint.
- Owner-managed memory with verification status.
- Browser Web Speech API voice page (browser foreground only).
- Windows companion prototype with explicit folder allowlists, device-token pairing, read-only file/Git operations and approval-gated file writes.
- Read-only GitHub integration with encrypted token storage.
- Guided Windows bootstrapper that pairs the companion and can create an optional sign-in startup shortcut.

### Not yet complete or not verified

- A dedicated DARKO Supabase project and applied migrations.
- Configured Vercel environment variables and a working authenticated production workspace.
- End-to-end tests against a real Supabase project.
- Full Windows desktop automation, wake word, mouse/keyboard control, application control and a signed standalone installer.
- Cloud research/search provider and broad third-party integrations (email, calendar, Facebook/Instagram, Vercel, telephony).
- True real-time/background voice and phone calling.
- Android app and mobile device companion.
- Production launch and testing on the target ThinkPad.

A READY Vercel preview only confirms that Vercel produced a deployment. It does not prove the app is operational. Without the DARKO Supabase URL and publishable key, the current preview redirects to /setup.

## Laptop-first release sequence

1. Complete code, database, auth, approval and security review.
2. Provision a dedicated DARKO database and apply migrations only after the owner confirms the target project. Existing JITU AI and MintQA projects must not be modified as a workaround.
3. Configure secrets through the hosting provider's secure environment-variable interface; never paste secrets into chat or commit them.
4. Complete and test the Windows companion and guided installer.
5. Test pairing, permissions, approvals, offline recovery and startup on the target Windows laptop.
6. Only after the laptop release is stable, begin Android and mobile-browser work.

## Database

Migrations are in supabase/migrations/. They are committed but have not been applied to a live DARKO database. Review them in order, starting at 0001_foundation.sql and ending at 0011_restrict_trigger_function_execution.sql. Do not run them against JITU AI or MintQA.

Required environment variable names are listed in .env.example. Configure them in Vercel or a local .env.local file. The service-role key, AI key, cron secret and integration-encryption key are server-only.

## Windows companion

See companion/README.md. The current companion supports only a small allowlist of local operations. It is not yet the full Ultron-like desktop operator described in the product vision.

## Quality checks

Run locally after installing dependencies:

    npm run check

This runs lint, TypeScript checks, tests and a production build. After deployment, run:

    node scripts/smoke.mjs https://YOUR-DARKO-URL

Also run the Windows companion tests from companion/:

    python -m unittest test_companion.py

## Security

This repository is public. Never commit API keys, access tokens, passwords, private customer data or production secrets. Review all migrations and approval paths before connecting real accounts. The owner must approve external or irreversible actions.
