-- DARKO foundation: owner-scoped tables with RLS. Apply via Supabase SQL editor or CLI.
create extension if not exists pgcrypto;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  language text not null default 'bn' check (language in ('bn','en')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  status text not null default 'active' check (status in ('active','completed','paused')),
  due_date date,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  title text not null,
  status text not null default 'queued' check (status in ('queued','running','completed','failed','scheduled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  business_name text not null,
  website text,
  location text,
  contact text,
  source text,
  category text,
  opportunity text,
  estimated_value numeric(12,2),
  status text not null default 'new' check (status in ('new','contacted','qualified','won','lost')),
  follow_up_date date,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  contact text,
  status text not null default 'active' check (status in ('active','inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.approvals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  requested_by text not null,            -- agent name
  action text not null,                  -- what DARKO wants to do
  reason text not null,
  target_resource text,
  payload jsonb not null default '{}',   -- exact content/changes
  risks text,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  decided_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  actor text not null,
  event text not null,
  detail jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create index on public.projects(owner_id, status);
create index on public.tasks(owner_id, status);
create index on public.leads(owner_id, status);
create index on public.clients(owner_id);
create index on public.approvals(owner_id, status);
create index on public.activity_logs(owner_id, created_at desc);

-- RLS on everything
alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.tasks enable row level security;
alter table public.leads enable row level security;
alter table public.clients enable row level security;
alter table public.approvals enable row level security;
alter table public.activity_logs enable row level security;

create policy "own profile" on public.profiles for all
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

do $$ declare t text; begin
  foreach t in array array['projects','tasks','leads','clients'] loop
    execute format('create policy "owner all" on public.%I for all using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()))', t);
  end loop;
end $$;

-- Approvals: owner may read, create, and decide. Cannot delete.
create policy "approvals read" on public.approvals for select using (owner_id = (select auth.uid()));
create policy "approvals insert" on public.approvals for insert with check (owner_id = (select auth.uid()) and status = 'pending');
create policy "approvals decide" on public.approvals for update
  using (owner_id = (select auth.uid()) and status = 'pending')
  with check (owner_id = (select auth.uid()) and status in ('approved','rejected'));

-- Audit log is append-only: no update or delete policies exist.
create policy "log read" on public.activity_logs for select using (owner_id = (select auth.uid()));
create policy "log insert" on public.activity_logs for insert with check (owner_id = (select auth.uid()));

-- Create a profile automatically on signup.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name) values (new.id, split_part(new.email, '@', 1));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();