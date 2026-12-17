create table public.proposals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null,
  client_id uuid references public.clients(id) on delete set null,
  lead_id uuid references public.leads(id) on delete set null,
  amount numeric(12,2) check (amount >= 0),
  currency text not null default 'BDT',
  status text not null default 'draft' check (status in ('draft','sent','accepted','rejected')),
  body text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check (kind in ('income','expense')),
  amount numeric(12,2) not null check (amount > 0),
  currency text not null default 'BDT',
  category text,
  description text,
  project_id uuid references public.projects(id) on delete set null,
  status text not null default 'paid' check (status in ('paid','pending')),
  occurred_on date not null default current_date,
  created_at timestamptz not null default now()
);

create index on public.proposals(owner_id, status);
create index on public.transactions(owner_id, occurred_on desc);

alter table public.proposals enable row level security;
alter table public.transactions enable row level security;
create policy "owner all" on public.proposals for all
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "owner all" on public.transactions for all
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));