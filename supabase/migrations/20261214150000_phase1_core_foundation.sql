-- DARKO Phase 1: core owner-scoped data foundation
-- Apply only to a dedicated DARKO Supabase project after reviewing this migration.
-- This migration does not create auth users or seed personal/business data.

begin;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (display_name is null or char_length(display_name) between 1 and 100),
  avatar_url text check (avatar_url is null or char_length(avatar_url) <= 2048),
  locale text not null default 'en' check (locale in ('en', 'bn')),
  timezone text not null default 'Asia/Dhaka' check (char_length(timezone) between 1 and 100),
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now()
);

create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete restrict default auth.uid(),
  name text not null check (char_length(btrim(name)) between 2 and 120),
  slug text unique check (
    slug is null or (
      char_length(slug) between 2 and 80
      and slug = lower(slug)
      and slug ~ '^[a-z0-9]+([_-][a-z0-9]+)*$'
    )
  ),
  description text check (description is null or char_length(description) <= 2000),
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now()
);

create table if not exists public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  actor_id uuid references auth.users (id) on delete set null default auth.uid(),
  event_type text not null check (char_length(btrim(event_type)) between 2 and 100),
  entity_type text check (entity_type is null or char_length(entity_type) <= 80),
  entity_id uuid,
  summary text not null check (char_length(btrim(summary)) between 1 and 500),
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default pg_catalog.now()
);

create table if not exists public.approvals (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  requested_by uuid not null references auth.users (id) on delete restrict default auth.uid(),
  action_type text not null check (char_length(btrim(action_type)) between 2 and 100),
  title text not null check (char_length(btrim(title)) between 1 and 160),
  description text check (description is null or char_length(description) <= 4000),
  payload jsonb not null default '{}'::jsonb check (jsonb_typeof(payload) = 'object'),
  risk_level text not null default 'medium' check (risk_level in ('low', 'medium', 'high', 'critical')),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled', 'expired')),
  expires_at timestamptz,
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  constraint approvals_review_fields_consistent check (
    (status = 'pending' and reviewed_at is null and reviewed_by is null)
    or
    (status <> 'pending' and reviewed_at is not null)
  )
);

-- Query indexes for the dashboard, activity feed, and approval queue.
create index if not exists organizations_owner_created_idx
  on public.organizations (owner_id, created_at desc);
create index if not exists activity_logs_org_created_idx
  on public.activity_logs (organization_id, created_at desc);
create index if not exists activity_logs_actor_created_idx
  on public.activity_logs (actor_id, created_at desc);
create index if not exists approvals_org_status_created_idx
  on public.approvals (organization_id, status, created_at desc);
create index if not exists approvals_pending_expiry_idx
  on public.approvals (expires_at)
  where status = 'pending' and expires_at is not null;

-- Keep mutable records' updated_at timestamps consistent.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at before update on public.profiles
for each row execute function public.set_updated_at();
drop trigger if exists organizations_set_updated_at on public.organizations;
create trigger organizations_set_updated_at before update on public.organizations
for each row execute function public.set_updated_at();
drop trigger if exists approvals_set_updated_at on public.approvals;
create trigger approvals_set_updated_at before update on public.approvals
for each row execute function public.set_updated_at();

-- Approval decisions are one-way: pending -> approved/rejected/cancelled/expired.
-- The database stamps the decision; clients cannot edit the action payload or reviewer.
create or replace function public.stamp_approval_decision()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  if new.status is distinct from old.status then
    if old.status <> 'pending'
       or new.status not in ('approved', 'rejected', 'cancelled', 'expired') then
      raise exception 'Invalid approval status transition'
        using errcode = 'check_violation';
    end if;
    new.reviewed_at := pg_catalog.now();
    new.reviewed_by := auth.uid();
  end if;
  return new;
end;
$$;

drop trigger if exists approvals_stamp_decision on public.approvals;
create trigger approvals_stamp_decision before update of status on public.approvals
for each row execute function public.stamp_approval_decision();

-- Every decision writes its audit event in the same transaction as the status change.
-- If the audit insert fails, the approval decision is rolled back as well.
create or replace function public.log_approval_decision()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  insert into public.activity_logs (
    organization_id, actor_id, event_type, entity_type, entity_id, summary, metadata
  ) values (
    new.organization_id,
    auth.uid(),
    'approval.' || new.status,
    'approval',
    new.id,
    'Approval ' || new.status || ': ' || new.title,
    jsonb_build_object(
      'approval_id', new.id,
      'action_type', new.action_type,
      'risk_level', new.risk_level,
      'decision', new.status
    )
  );
  return new;
end;
$$;

drop trigger if exists approvals_write_audit_event on public.approvals;
create trigger approvals_write_audit_event after update of status on public.approvals
for each row when (old.status is distinct from new.status)
execute function public.log_approval_decision();

-- RLS is mandatory for every exposed public table.
alter table public.profiles enable row level security;
alter table public.organizations enable row level security;
alter table public.activity_logs enable row level security;
alter table public.approvals enable row level security;

-- Profiles: a signed-in user can access only their own profile.
drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles for select to authenticated
using ((select auth.uid()) = id);
drop policy if exists profiles_insert_own on public.profiles;
create policy profiles_insert_own on public.profiles for insert to authenticated
with check ((select auth.uid()) = id);
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles for update to authenticated
using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- Organizations: only the owner can read, create, or update their workspace.
drop policy if exists organizations_select_owner on public.organizations;
create policy organizations_select_owner on public.organizations for select to authenticated
using ((select auth.uid()) = owner_id);
drop policy if exists organizations_insert_owner on public.organizations;
create policy organizations_insert_owner on public.organizations for insert to authenticated
with check ((select auth.uid()) = owner_id);
drop policy if exists organizations_update_owner on public.organizations;
create policy organizations_update_owner on public.organizations for update to authenticated
using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);

-- Activity logs: owner can read workspace history; authenticated owner may append
-- events only as themselves. No UPDATE or DELETE policy is intentionally provided.
drop policy if exists activity_logs_select_owner on public.activity_logs;
create policy activity_logs_select_owner on public.activity_logs for select to authenticated
using (exists (
  select 1 from public.organizations o
  where o.id = activity_logs.organization_id and o.owner_id = (select auth.uid())
));
drop policy if exists activity_logs_insert_owner on public.activity_logs;
create policy activity_logs_insert_owner on public.activity_logs for insert to authenticated
with check (
  actor_id = (select auth.uid())
  and exists (
    select 1 from public.organizations o
    where o.id = activity_logs.organization_id and o.owner_id = (select auth.uid())
  )
);

-- Approvals: workspace owner can read and create requests and decide pending ones.
-- Column-level UPDATE grant below limits changes to status only.
drop policy if exists approvals_select_owner on public.approvals;
create policy approvals_select_owner on public.approvals for select to authenticated
using (exists (
  select 1 from public.organizations o
  where o.id = approvals.organization_id and o.owner_id = (select auth.uid())
));
drop policy if exists approvals_insert_owner on public.approvals;
create policy approvals_insert_owner on public.approvals for insert to authenticated
with check (
  requested_by = (select auth.uid()) and status = 'pending'
  and reviewed_at is null and reviewed_by is null
  and exists (
    select 1 from public.organizations o
    where o.id = approvals.organization_id and o.owner_id = (select auth.uid())
  )
);
drop policy if exists approvals_update_owner on public.approvals;
create policy approvals_update_owner on public.approvals for update to authenticated
using (
  status = 'pending'
  and exists (
    select 1 from public.organizations o
    where o.id = approvals.organization_id and o.owner_id = (select auth.uid())
  )
)
with check (exists (
  select 1 from public.organizations o
  where o.id = approvals.organization_id and o.owner_id = (select auth.uid())
));

-- Explicit least-privilege Data API grants. RLS still determines which rows are visible.
grant usage on schema public to authenticated;
revoke all on table public.profiles, public.organizations, public.activity_logs, public.approvals from anon, authenticated;

grant select on public.profiles to authenticated;
grant insert (id, display_name, avatar_url, locale, timezone) on public.profiles to authenticated;
grant update (display_name, avatar_url, locale, timezone) on public.profiles to authenticated;

grant select on public.organizations to authenticated;
grant insert (owner_id, name, slug, description) on public.organizations to authenticated;
grant update (name, slug, description) on public.organizations to authenticated;

grant select on public.activity_logs to authenticated;
grant insert (organization_id, actor_id, event_type, entity_type, entity_id, summary, metadata)
  on public.activity_logs to authenticated;

grant select on public.approvals to authenticated;
grant insert (organization_id, requested_by, action_type, title, description, payload, risk_level, expires_at)
  on public.approvals to authenticated;
grant update (status) on public.approvals to authenticated;

-- No DELETE grants are issued. Activity history and approval records are retained.
-- service_role is intentionally not granted here; trusted server-side operations
-- use the platform's service role only when a later feature explicitly requires it.

commit;
