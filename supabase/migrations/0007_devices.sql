-- Devices (Windows companion). Secrets are stored only as SHA-256 hashes and are never readable from the browser.
create table public.devices (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null default 'Unpaired device',
  platform text,
  pairing_hash text,
  pairing_expires_at timestamptz,
  token_hash text unique,
  last_seen_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index devices_pairing_hash on public.devices(pairing_hash) where pairing_hash is not null;
alter table public.devices enable row level security;
create policy "devices read" on public.devices for select using (owner_id = (select auth.uid()));
create policy "devices insert" on public.devices for insert with check (owner_id = (select auth.uid()) and token_hash is null);
create policy "devices revoke" on public.devices for update using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
revoke all on public.devices from anon, authenticated;
grant select (id, owner_id, name, platform, last_seen_at, revoked_at, pairing_expires_at, created_at) on public.devices to authenticated;
grant insert (name, pairing_hash, pairing_expires_at) on public.devices to authenticated;
grant update (revoked_at) on public.devices to authenticated;

create table public.device_tasks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  device_id uuid not null references public.devices(id) on delete cascade,
  op text not null check (op in ('ping','list_dir','read_file','git_status','write_file')),
  params jsonb not null default '{}',
  status text not null default 'queued' check (status in ('awaiting_approval','queued','running','succeeded','failed','rejected')),
  approval_id uuid references public.approvals(id) on delete set null,
  result jsonb,
  error text,
  claimed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.device_tasks(device_id, status);
create index on public.device_tasks(owner_id, created_at desc);
alter table public.device_tasks enable row level security;
create policy "tasks read" on public.device_tasks for select using (owner_id = (select auth.uid()));
create policy "tasks insert" on public.device_tasks for insert with check (
  owner_id = (select auth.uid())
  and exists (select 1 from public.devices d where d.id = device_id and d.owner_id = (select auth.uid()) and d.revoked_at is null)
  and (approval_id is null or exists (select 1 from public.approvals a where a.id = approval_id and a.owner_id = (select auth.uid()) and a.status = 'pending'))
);
revoke all on public.device_tasks from anon, authenticated;
grant select on public.device_tasks to authenticated;
grant insert (device_id, op, params, approval_id) on public.device_tasks to authenticated;

-- Sensitive operations can never start as "queued": they wait for an approval.
create function public.device_tasks_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.op = 'write_file' then
    if new.approval_id is null then raise exception 'write_file requires an approval request'; end if;
    new.status := 'awaiting_approval';
  else
    new.status := 'queued';
  end if;
  return new;
end $$;
create trigger device_tasks_guard_trg before insert on public.device_tasks
  for each row execute function public.device_tasks_guard();

-- The owner's approval decision releases or cancels the waiting task.
create function public.device_tasks_release() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.device_tasks
     set status = case when new.status = 'approved' then 'queued' else 'rejected' end, updated_at = now()
   where approval_id = new.id and status = 'awaiting_approval';
  return new;
end $$;
create trigger device_tasks_release_trg after update on public.approvals
  for each row when (old.status = 'pending' and new.status <> 'pending')
  execute function public.device_tasks_release();