# DARKO database security verification

Run these checks only against a dedicated DARKO Supabase project after applying migrations 0001 through 0010 in order. Do not run them against JITU AI or MintQA.

## Migration order

1. 0001_foundation.sql
2. 0002_chat.sql
3. 0003_approvals.sql
4. 0004_workspace.sql
5. 0005_jobs_notifications.sql
6. 0006_memory.sql
7. 0007_devices.sql
8. 0008_integrations_marketing.sql
9. 0009_rate_limits.sql
10. 0010_owner_relationships.sql
11. 0011_restrict_trigger_function_execution.sql
12. 0012_bind_device_write_approval.sql

Stop on the first SQL error. Do not skip a migration or rerun a partially applied file without inspecting the database state.

## Schema checks

Confirm every application table has RLS enabled:

```sql
select n.nspname as schema_name, c.relname as table_name, c.relrowsecurity as rls_enabled
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
order by c.relname;
```

Confirm the relationship guards exist:

```sql
select event_object_table, trigger_name, action_timing, event_manipulation
from information_schema.triggers
where trigger_schema = 'public'
  and trigger_name like '%owner_relationships_trg'
order by event_object_table, trigger_name;
```

Confirm the device write gate exists:

```sql
select trigger_name, event_object_table
from information_schema.triggers
where trigger_schema = 'public'
  and trigger_name in ('device_tasks_guard_trg', 'device_tasks_release_trg');
```

## Required two-user isolation tests

Use two disposable test accounts, A and B. Never use real customer records.

- A must not read, update or delete B's projects, tasks, leads, clients, proposals, transactions, conversations, messages, approvals, notifications, memory entries, devices or device tasks.
- Attempt to create a task for B's project as A. Migration 0010 must reject it.
- Attempt to create a proposal for B's client or lead as A. Migration 0010 must reject it.
- Attempt to create a transaction for B's project as A. Migration 0010 must reject it.
- Attempt to insert a message into B's conversation as A. Migration 0010 must reject it.
- Attempt to create a device task referencing B's device or approval as A. Migration 0010 must reject it.

## Approval and device tests

- A newly inserted approval must be pending.
- An approval decision must freeze its action, reason, target, payload and requester fields.
- A decided approval cannot be changed a second time.
- A write_file task without an approval must fail.
- A write_file task with a pending approval must remain awaiting_approval.
- A pending approval for a different device, path, or payload must not release a write_file task.
- Approving that request must release exactly its linked task to queued; rejecting it must set the linked task to rejected.
- A revoked device must not authenticate or receive tasks.
- Pairing codes must be single-use and expire after 10 minutes.
- The service-role key must never be exposed to browser bundles or client-side code.

## Operational checks

- Verify rate limiting fails closed when the rate_limits migration is absent or the RPC fails.
- Verify cron endpoints reject requests without the correct CRON_SECRET.
- Verify owner-visible notifications can only be marked read, not rewritten.
- Confirm integration token ciphertext is not selectable by authenticated users.
- Run `npm run check`, Windows companion tests, and a live end-to-end test after the database is provisioned.
