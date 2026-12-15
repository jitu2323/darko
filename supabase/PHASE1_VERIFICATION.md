# DARKO Phase 1–4 — Database and workflow verification

This checklist is for a dedicated DARKO Supabase project only. The migration is committed but has **not** been applied to any database.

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
select table_name, rowsecurity
from information_schema.tables t
join pg_catalog.pg_class c on c.relname = t.table_name
join pg_catalog.pg_namespace n on n.oid = c.relnamespace and n.nspname = t.table_schema
where t.table_schema = 'public'
  and t.table_name in (
    'profiles', 'organizations', 'activity_logs', 'approvals',
    'projects', 'tasks', 'leads', 'clients', 'proposals', 'finance_entries'
  )
order by t.table_name;
```

Expected: ten rows, each with `rowsecurity = true`.

Check approval triggers:

```sql
select trigger_name, event_manipulation, event_object_table, action_timing
from information_schema.triggers
where trigger_schema = 'public' and event_object_table = 'approvals'
order by trigger_name;
```

Expected: `approvals_stamp_decision` and `approvals_write_audit_event`.

## Authenticated application tests

Use two separate test accounts (User A and User B) in a non-production DARKO project.

- [ ] User A can create and read only User A's profile and organization.
- [ ] User B cannot read or update User A's profile or organization.
- [ ] User A can create and read approval requests for User A's organization.
- [ ] User A can approve or reject a pending request from the approval page.
- [ ] A decision creates exactly one `approval.approved` or `approval.rejected` activity event.
- [ ] The audit event and approval decision commit or roll back together.
- [ ] The database stamps `reviewed_at` and `reviewed_by` for the decision.
- [ ] User B cannot read or decide User A's approval.
- [ ] A terminal approval cannot be changed to another status.
- [ ] Double submission cannot create a second decision event.
- [ ] User A can create/read/update projects, tasks, leads, clients, and proposals in their own organization.
- [ ] User B cannot read or change User A's workspace records.
- [ ] A task cannot reference a project in another organization.
- [ ] A proposal cannot reference a client in another organization.
- [ ] Finance entries can be created and read but not updated or deleted through the authenticated Data API.
- [ ] Currency constraints reject values other than BDT in this phase.
- [ ] Anonymous requests cannot read or write private workspace data.
- [ ] Authenticated users cannot delete workspace records through the Data API.

## Important implementation notes

- The migration does not create a profile automatically when a user signs up. The application creates the authenticated user's profile during onboarding.
- Organizations currently use a single-owner model. Do not add team membership access until a membership table and its own RLS model are designed.
- Activity logs are append-only for authenticated users. The approval audit trigger runs in the same database transaction as the decision; if the audit insert fails, the decision is rolled back.
- Approval records store an action description and JSON payload. They do not execute the action. Execution belongs in a later server-side approval gateway.
- Projects, tasks, leads, clients, proposals, and finance entries are owner-scoped. Finance is a manual BDT ledger, not bank synchronization or a full accounting system.
- RLS and SQL grants are separate controls. The migration grants authenticated access explicitly and relies on RLS to restrict rows.
- New Supabase projects may not expose public tables through the Data API by default. Verify Data API schema exposure if the client receives a schema-cache or relation-not-found error.
- Never put a Supabase service-role or secret key in a `NEXT_PUBLIC_*` variable or browser bundle.
