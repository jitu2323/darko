# DARKO Phase 1 — Database verification

> **Note:** the draft migration this checklist refers to was moved to `supabase/archive/` (see its README). The schema to apply is now `migrations/0001` to `0009`, in order. The checks below target the four original tables and still work for `profiles`, `activity_logs` and `approvals`; `organizations` is not part of the current schema. Full steps: `docs/DEPLOY.md`.


This checklist is for the dedicated DARKO Supabase project only. The migration has **not** been applied to any database by committing these files.

## Before applying

- [ ] Create or select a dedicated DARKO Supabase project.
- [ ] Confirm the project reference and organization before linking the CLI.
- [ ] Back up the target database if it contains data.
- [ ] Review `migrations/20261214150000_phase1_core_foundation.sql`.
- [ ] Confirm no existing JITU AI or MintQA project is selected.
- [ ] Apply the migration to the DARKO project only.

> The current Supabase free-project limit previously blocked creation of DARKO. Do not pause, delete, or upgrade any existing project to work around that limit without explicit owner approval.

## Schema checks

Run in the DARKO SQL Editor after applying:

```sql
select
  table_schema,
  table_name,
  rowsecurity
from information_schema.tables t
join pg_catalog.pg_class c
  on c.relname = t.table_name
join pg_catalog.pg_namespace n
  on n.oid = c.relnamespace
 and n.nspname = t.table_schema
where t.table_schema = 'public'
  and t.table_name in ('profiles', 'organizations', 'activity_logs', 'approvals')
order by t.table_name;
```

Expected: four rows, each with `rowsecurity = true`.

Check indexes:

```sql
select tablename, indexname
from pg_indexes
where schemaname = 'public'
  and tablename in ('profiles', 'organizations', 'activity_logs', 'approvals')
order by tablename, indexname;
```

Check policies:

```sql
select schemaname, tablename, policyname, cmd, roles
from pg_policies
where schemaname = 'public'
  and tablename in ('profiles', 'organizations', 'activity_logs', 'approvals')
order by tablename, policyname;
```

Check grants:

```sql
select table_name, grantee, privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and table_name in ('profiles', 'organizations', 'activity_logs', 'approvals')
order by table_name, grantee, privilege_type;
```

## Authenticated application tests

Use two separate test accounts (User A and User B) in a non-production DARKO project.

- [ ] User A can create and read only User A's profile.
- [ ] User B cannot read or update User A's profile.
- [ ] User A can create and read an organization owned by User A.
- [ ] User B cannot read or update User A's organization.
- [ ] User A can append an activity event to User A's organization.
- [ ] User A can read that activity event.
- [ ] User B cannot read or append events to User A's organization.
- [ ] User A cannot update or delete an existing activity event.
- [ ] User A can create a pending approval for User A's organization.
- [ ] User A can change a pending approval's status to approved or rejected.
- [ ] The database stamps `reviewed_at` and `reviewed_by` when the status changes.
- [ ] User A cannot modify approval payload, action type, organization, or requester through the authenticated Data API.
- [ ] User B cannot read or decide User A's approval.
- [ ] A terminal approval cannot be changed to another status.
- [ ] Anonymous requests cannot read or write any of the four tables.

## Important implementation notes

- The migration does not create a profile automatically when a user signs up. The application should create/upsert the authenticated user's profile after sign-in, using the user's verified Auth ID.
- Organizations currently use a single-owner model. Do not add team membership access until a membership table and its own RLS model are designed.
- Activity logs are append-only for authenticated users. Trusted server-side services may need a separately reviewed write path later.
- Approval records store an action description and JSON payload. They do not execute the action. Execution belongs in a later server-side approval gateway.
- RLS and SQL grants are separate controls. The migration grants authenticated access explicitly and relies on RLS to restrict rows.
- New Supabase projects may not expose public tables through the Data API by default. Verify the project's Data API schema exposure settings if the client receives a schema-cache or relation-not-found error.
- Never put a Supabase service-role or secret key in a `NEXT_PUBLIC_*` variable or browser bundle.
