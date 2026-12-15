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


-- Phase 4: owner-scoped business workspace modules.
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  name text not null check (char_length(btrim(name)) between 2 and 160),
  description text check (description is null or char_length(description) <= 4000),
  status text not null default 'active' check (status in ('active', 'on_hold', 'completed', 'archived')),
  due_date date,
  budget_amount numeric(12,2) check (budget_amount is null or budget_amount >= 0),
  currency text not null default 'BDT' check (currency = 'BDT'),
  created_by uuid not null references auth.users(id) default auth.uid(),
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  unique (id, organization_id)
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  project_id uuid,
  title text not null check (char_length(btrim(title)) between 2 and 180),
  description text check (description is null or char_length(description) <= 4000),
  status text not null default 'todo' check (status in ('todo', 'in_progress', 'blocked', 'done')),
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
  due_date date,
  created_by uuid not null references auth.users(id) default auth.uid(),
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  foreign key (project_id, organization_id) references public.projects(id, organization_id) on delete restrict
);

create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  name text not null check (char_length(btrim(name)) between 2 and 160),
  company text check (company is null or char_length(company) <= 160),
  email text check (email is null or char_length(email) <= 254),
  phone text check (phone is null or char_length(phone) <= 40),
  source text check (source is null or char_length(source) <= 100),
  status text not null default 'new' check (status in ('new', 'contacted', 'qualified', 'proposal', 'won', 'lost')),
  estimated_value numeric(12,2) check (estimated_value is null or estimated_value >= 0),
  currency text not null default 'BDT' check (currency = 'BDT'),
  notes text check (notes is null or char_length(notes) <= 4000),
  created_by uuid not null references auth.users(id) default auth.uid(),
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now()
);

create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  name text not null check (char_length(btrim(name)) between 2 and 160),
  company text check (company is null or char_length(company) <= 160),
  email text check (email is null or char_length(email) <= 254),
  phone text check (phone is null or char_length(phone) <= 40),
  status text not null default 'active' check (status in ('active', 'inactive')),
  notes text check (notes is null or char_length(notes) <= 4000),
  created_by uuid not null references auth.users(id) default auth.uid(),
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  unique (id, organization_id)
);

create table if not exists public.proposals (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  client_id uuid,
  title text not null check (char_length(btrim(title)) between 2 and 180),
  details text check (details is null or char_length(details) <= 6000),
  amount numeric(12,2) not null check (amount > 0),
  currency text not null default 'BDT' check (currency = 'BDT'),
  status text not null default 'draft' check (status in ('draft', 'sent', 'accepted', 'rejected', 'expired')),
  valid_until date,
  created_by uuid not null references auth.users(id) default auth.uid(),
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  foreign key (client_id, organization_id) references public.clients(id, organization_id) on delete restrict
);

create table if not exists public.finance_entries (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  entry_type text not null check (entry_type in ('income', 'expense')),
  category text not null check (char_length(btrim(category)) between 2 and 80),
  amount numeric(12,2) not null check (amount > 0),
  currency text not null default 'BDT' check (currency = 'BDT'),
  description text check (description is null or char_length(description) <= 1000),
  occurred_on date not null default current_date,
  created_by uuid not null references auth.users(id) default auth.uid(),
  created_at timestamptz not null default pg_catalog.now()
);

create index if not exists projects_org_status_created_idx on public.projects(organization_id, status, created_at desc);
create index if not exists tasks_org_status_due_idx on public.tasks(organization_id, status, due_date);
create index if not exists tasks_project_idx on public.tasks(project_id) where project_id is not null;
create index if not exists leads_org_status_created_idx on public.leads(organization_id, status, created_at desc);
create index if not exists clients_org_created_idx on public.clients(organization_id, created_at desc);
create index if not exists proposals_org_status_created_idx on public.proposals(organization_id, status, created_at desc);
create index if not exists finance_org_date_idx on public.finance_entries(organization_id, occurred_on desc);

drop trigger if exists projects_set_updated_at on public.projects;
create trigger projects_set_updated_at before update on public.projects for each row execute function public.set_updated_at();
drop trigger if exists tasks_set_updated_at on public.tasks;
create trigger tasks_set_updated_at before update on public.tasks for each row execute function public.set_updated_at();
drop trigger if exists leads_set_updated_at on public.leads;
create trigger leads_set_updated_at before update on public.leads for each row execute function public.set_updated_at();
drop trigger if exists clients_set_updated_at on public.clients;
create trigger clients_set_updated_at before update on public.clients for each row execute function public.set_updated_at();
drop trigger if exists proposals_set_updated_at on public.proposals;
create trigger proposals_set_updated_at before update on public.proposals for each row execute function public.set_updated_at();

alter table public.projects enable row level security;
alter table public.tasks enable row level security;
alter table public.leads enable row level security;
alter table public.clients enable row level security;
alter table public.proposals enable row level security;
alter table public.finance_entries enable row level security;

create policy projects_select_owner on public.projects for select to authenticated
using (exists (select 1 from public.organizations o where o.id = projects.organization_id and o.owner_id = (select auth.uid())));
create policy projects_insert_owner on public.projects for insert to authenticated
with check (created_by = (select auth.uid()) and exists (select 1 from public.organizations o where o.id = projects.organization_id and o.owner_id = (select auth.uid())));
create policy projects_update_owner on public.projects for update to authenticated
using (exists (select 1 from public.organizations o where o.id = projects.organization_id and o.owner_id = (select auth.uid())))
with check (exists (select 1 from public.organizations o where o.id = projects.organization_id and o.owner_id = (select auth.uid())));

create policy tasks_select_owner on public.tasks for select to authenticated
using (exists (select 1 from public.organizations o where o.id = tasks.organization_id and o.owner_id = (select auth.uid())));
create policy tasks_insert_owner on public.tasks for insert to authenticated
with check (
  created_by = (select auth.uid())
  and exists (select 1 from public.organizations o where o.id = tasks.organization_id and o.owner_id = (select auth.uid()))
  and (project_id is null or exists (select 1 from public.projects p where p.id = tasks.project_id and p.organization_id = tasks.organization_id))
);
create policy tasks_update_owner on public.tasks for update to authenticated
using (exists (select 1 from public.organizations o where o.id = tasks.organization_id and o.owner_id = (select auth.uid())))
with check (
  exists (select 1 from public.organizations o where o.id = tasks.organization_id and o.owner_id = (select auth.uid()))
  and (project_id is null or exists (select 1 from public.projects p where p.id = tasks.project_id and p.organization_id = tasks.organization_id))
);

create policy leads_select_owner on public.leads for select to authenticated
using (exists (select 1 from public.organizations o where o.id = leads.organization_id and o.owner_id = (select auth.uid())));
create policy leads_insert_owner on public.leads for insert to authenticated
with check (created_by = (select auth.uid()) and exists (select 1 from public.organizations o where o.id = leads.organization_id and o.owner_id = (select auth.uid())));
create policy leads_update_owner on public.leads for update to authenticated
using (exists (select 1 from public.organizations o where o.id = leads.organization_id and o.owner_id = (select auth.uid())))
with check (exists (select 1 from public.organizations o where o.id = leads.organization_id and o.owner_id = (select auth.uid())));

create policy clients_select_owner on public.clients for select to authenticated
using (exists (select 1 from public.organizations o where o.id = clients.organization_id and o.owner_id = (select auth.uid())));
create policy clients_insert_owner on public.clients for insert to authenticated
with check (created_by = (select auth.uid()) and exists (select 1 from public.organizations o where o.id = clients.organization_id and o.owner_id = (select auth.uid())));
create policy clients_update_owner on public.clients for update to authenticated
using (exists (select 1 from public.organizations o where o.id = clients.organization_id and o.owner_id = (select auth.uid())))
with check (exists (select 1 from public.organizations o where o.id = clients.organization_id and o.owner_id = (select auth.uid())));

create policy proposals_select_owner on public.proposals for select to authenticated
using (exists (select 1 from public.organizations o where o.id = proposals.organization_id and o.owner_id = (select auth.uid())));
create policy proposals_insert_owner on public.proposals for insert to authenticated
with check (
  created_by = (select auth.uid())
  and exists (select 1 from public.organizations o where o.id = proposals.organization_id and o.owner_id = (select auth.uid()))
  and (client_id is null or exists (select 1 from public.clients c where c.id = proposals.client_id and c.organization_id = proposals.organization_id))
);
create policy proposals_update_owner on public.proposals for update to authenticated
using (exists (select 1 from public.organizations o where o.id = proposals.organization_id and o.owner_id = (select auth.uid())))
with check (
  exists (select 1 from public.organizations o where o.id = proposals.organization_id and o.owner_id = (select auth.uid()))
  and (client_id is null or exists (select 1 from public.clients c where c.id = proposals.client_id and c.organization_id = proposals.organization_id))
);

create policy finance_entries_select_owner on public.finance_entries for select to authenticated
using (exists (select 1 from public.organizations o where o.id = finance_entries.organization_id and o.owner_id = (select auth.uid())));
create policy finance_entries_insert_owner on public.finance_entries for insert to authenticated
with check (created_by = (select auth.uid()) and exists (select 1 from public.organizations o where o.id = finance_entries.organization_id and o.owner_id = (select auth.uid())));

grant select on public.projects, public.tasks, public.leads, public.clients, public.proposals, public.finance_entries to authenticated;
grant insert (organization_id, name, description, status, due_date, budget_amount, currency, created_by) on public.projects to authenticated;
grant update (name, description, status, due_date, budget_amount) on public.projects to authenticated;
grant insert (organization_id, project_id, title, description, status, priority, due_date, created_by) on public.tasks to authenticated;
grant update (project_id, title, description, status, priority, due_date) on public.tasks to authenticated;
grant insert (organization_id, name, company, email, phone, source, status, estimated_value, currency, notes, created_by) on public.leads to authenticated;
grant update (name, company, email, phone, source, status, estimated_value, notes) on public.leads to authenticated;
grant insert (organization_id, name, company, email, phone, status, notes, created_by) on public.clients to authenticated;
grant update (name, company, email, phone, status, notes) on public.clients to authenticated;
grant insert (organization_id, client_id, title, details, amount, currency, status, valid_until, created_by) on public.proposals to authenticated;
grant update (client_id, title, details, amount, status, valid_until) on public.proposals to authenticated;
grant insert (organization_id, entry_type, category, amount, currency, description, occurred_on, created_by) on public.finance_entries to authenticated;

commit;
