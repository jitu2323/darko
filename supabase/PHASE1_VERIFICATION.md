# DARKO Phase 1–6 — Database and workflow verification

This checklist is for a dedicated DARKO Supabase project only. The migrations are committed but have **not** been applied to any database.

## Before applying

- [ ] Create or select a dedicated DARKO Supabase project.
- [ ] Confirm the project reference and organization before linking the CLI.
- [ ] Back up the target database if it contains data.
- [ ] Review the migrations in chronological order:
  - `migrations/20261214150000_phase1_core_foundation.sql`
  - `migrations/20261215150000_phase6_cloud_notifications.sql`
- [ ] Confirm no existing JITU AI or MintQA project is selected.
- [ ] Apply migrations to the dedicated DARKO project only.

> The Supabase Free project limit previously blocked creation of DARKO. Do not pause, delete, or upgrade any existing project to work around that limit without explicit owner approval.

## Schema and RLS checks

Run in the DARKO SQL Editor after applying both migrations:

```sql
select c.relname as table_name, c.relrowsecurity as rls_enabled
from pg_catalog.pg_class c
join pg_catalog.pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in (
    'profiles', 'organizations', 'activity_logs', 'approvals',
    'projects', 'tasks', 'leads', 'clients', 'proposals', 'finance_entries',
    'agent_jobs', 'notifications'
  )
  and c.relkind = 'r'
order by c.relname;
```

Expected: twelve rows, all with `rls_enabled = true`.

Check worker function permissions:

```sql
select routine_name, grantee, privilege_type
from information_schema.routine_privileges
where routine_schema = 'public'
  and routine_name in ('enqueue_task_deadline_jobs', 'claim_due_jobs', 'settle_job')
order by routine_name, grantee;
```

Expected: execution granted to `service_role`; not to `anon` or `authenticated`.

## Authenticated application tests

Use two separate test accounts (User A and User B) in a non-production DARKO project.

- [ ] User A can create and read only User A's profile and organization.
- [ ] User B cannot read or update User A's profile or organization.
- [ ] User A can create and decide approval requests for their own organization.
- [ ] Each approval decision creates exactly one audit event in the same transaction.
- [ ] User B cannot read or decide User A's approval.
- [ ] A terminal approval cannot be changed to another status.
- [ ] User A can create/read/update projects, tasks, leads, clients, and proposals in their own organization.
- [ ] User B cannot read or change User A's workspace records.
- [ ] Cross-organization task/project and proposal/client references are rejected.
- [ ] Finance entries are append-only through the authenticated Data API.
- [ ] Anonymous requests cannot read or write private workspace data.
- [ ] User A can read their notifications and mark them as read.
- [ ] User B cannot read or mark User A's notifications as read.
- [ ] Authenticated users cannot create or claim agent jobs directly.
- [ ] Authenticated users cannot invoke the service-role worker RPC functions.

## Scheduled worker tests

Set `SUPABASE_SERVICE_ROLE_KEY` and a random `CRON_SECRET` only in Vercel's encrypted server environment. Never expose either with a `NEXT_PUBLIC_*` prefix.

- [ ] Request without `Authorization: Bearer <CRON_SECRET>` returns 401.
- [ ] Valid secret with missing Supabase config returns a safe 503.
- [ ] Valid cron request enqueues only incomplete tasks due today/tomorrow or overdue (Asia/Dhaka calendar).
- [ ] Repeated daily scan does not duplicate jobs for the same task deadline.
- [ ] Two concurrent worker invocations do not claim the same job.
- [ ] Successful job creates one in-app notification and becomes completed.
- [ ] Duplicate notification insert is harmless.
- [ ] A task completed or rescheduled after enqueue is skipped safely.
- [ ] Failed job becomes eligible on the next daily cron run, then on the following daily run (one-day then two-day backoff), and becomes failed after three total attempts.
- [ ] Notifications are visible only to the owning account.
- [ ] Vercel cron runs once daily at 09:00 UTC (15:00 Asia/Dhaka) on the selected plan.

## Important implementation notes

- The initial migration does not auto-create a profile on signup; onboarding creates it.
- Organizations currently use a single-owner model. Team membership is not implemented.
- Activity logs are append-only for authenticated users. Approval audit events are written transactionally by the database trigger.
- Approval records do not execute the described action.
- Finance is a manual BDT ledger, not bank synchronization or a full accounting system.
- Phase 6 notifications are in-app only. No email, SMS, WhatsApp, push, or external message delivery is implemented.
- The queue currently accepts only the `notification.task_deadline` job type. The worker does not run arbitrary AI-generated code or external actions.
- Job claiming and retry scheduling are performed by restricted SECURITY DEFINER functions callable only by `service_role`. With Vercel Free's daily cron schedule, retries are processed on subsequent daily runs, not within minutes.
- The worker needs a dedicated DARKO Supabase database and server-side secrets before it can run successfully.
- Never put a Supabase service-role or secret key in a `NEXT_PUBLIC_*` variable or browser bundle.
