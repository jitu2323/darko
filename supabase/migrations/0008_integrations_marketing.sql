-- Integrations: provider tokens are stored ENCRYPTED (AES-256-GCM, key only on the server) and are never readable from the browser.
create table public.integrations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider in ('github')),
  status text not null default 'connected' check (status in ('connected','error')),
  account text,
  scopes text,
  token_enc text not null,
  last_sync timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, provider)
);
alter table public.integrations enable row level security;
create policy "integrations read" on public.integrations for select using (owner_id = (select auth.uid()));
create policy "integrations disconnect" on public.integrations for delete using (owner_id = (select auth.uid()));
revoke all on public.integrations from authenticated, anon;
grant select (id, owner_id, provider, status, account, scopes, last_sync, last_error, created_at, updated_at) on public.integrations to authenticated;
grant delete on public.integrations to authenticated;

-- Marketing drafts: nothing is ever published from here without an approval.
create table public.content_drafts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  platform text not null check (platform in ('facebook','instagram','other')),
  title text not null,
  body text not null check (char_length(body) <= 5000),
  status text not null default 'draft' check (status in ('draft','pending_approval','approved','rejected')),
  created_at timestamptz not null default now()
);
create index on public.content_drafts(owner_id, status);
alter table public.content_drafts enable row level security;
create policy "owner all" on public.content_drafts for all
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

-- The owner's approval decision updates the linked draft's status.
create function public.content_drafts_sync() returns trigger
language plpgsql security definer set search_path = '' as $$
declare did text := new.payload ->> 'draft_id';
begin
  if did ~* '^[0-9a-f-]{36}$' then
    update public.content_drafts set status = new.status
     where id = did::uuid and owner_id = new.owner_id and status = 'pending_approval';
  end if;
  return new;
end $$;
create trigger content_drafts_sync_trg after update on public.approvals
  for each row when (old.status = 'pending' and new.status <> 'pending')
  execute function public.content_drafts_sync();