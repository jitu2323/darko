create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null default 'New conversation',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  role text not null check (role in ('user','assistant')),
  content text not null check (char_length(content) between 1 and 20000),
  created_at timestamptz not null default now()
);
create index on public.conversations(owner_id, updated_at desc);
create index on public.messages(conversation_id, created_at);
create index on public.messages(owner_id, role, created_at desc);

alter table public.conversations enable row level security;
alter table public.messages enable row level security;

create policy "own conversations" on public.conversations for all
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "messages read" on public.messages for select using (owner_id = (select auth.uid()));
create policy "messages insert" on public.messages for insert with check (
  owner_id = (select auth.uid())
  and exists (select 1 from public.conversations c where c.id = conversation_id and c.owner_id = (select auth.uid()))
);