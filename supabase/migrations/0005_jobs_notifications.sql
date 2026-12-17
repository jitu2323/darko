create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null,
  priority text not null default 'normal' check (priority in ('low','normal','high','critical')),
  title text not null,
  body text,
  link text,
  dedupe_key text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
-- Duplicate suppression: the same event cannot notify the owner twice.
create unique index notifications_dedupe on public.notifications(owner_id, dedupe_key) where dedupe_key is not null;
create index on public.notifications(owner_id, created_at desc);
alter table public.notifications enable row level security;
create policy "notif read" on public.notifications for select using (owner_id = (select auth.uid()));
create policy "notif mark read" on public.notifications for update
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
revoke insert, update, delete on public.notifications from authenticated, anon;
grant update (read_at) on public.notifications to authenticated;  -- the owner can only mark as read

create table public.scheduled_jobs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check (kind in ('reminder','deadline_scan')),
  payload jsonb not null default '{}',
  run_at timestamptz not null default now(),
  status text not null default 'queued' check (status in ('queued','running','succeeded','failed','dead')),
  attempts int not null default 0,
  max_attempts int not null default 3,
  last_error text,
  idempotency_key text,
  locked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index scheduled_jobs_idem on public.scheduled_jobs(owner_id, idempotency_key) where idempotency_key is not null;
create index on public.scheduled_jobs(status, run_at);
alter table public.scheduled_jobs enable row level security;
create policy "jobs read" on public.scheduled_jobs for select using (owner_id = (select auth.uid()));
create policy "jobs insert" on public.scheduled_jobs for insert with check (owner_id = (select auth.uid()) and status = 'queued');
revoke all on public.scheduled_jobs from authenticated, anon;
grant select on public.scheduled_jobs to authenticated;
grant insert (kind, payload, run_at, idempotency_key) on public.scheduled_jobs to authenticated;

-- Atomic claim so two runners never take the same job; also recovers jobs stuck "running" for 10+ minutes.
create function public.claim_due_jobs(max_jobs int) returns setof public.scheduled_jobs
language plpgsql security definer set search_path = '' as $$
begin
  return query
  with c as (
    select id from public.scheduled_jobs
    where (status = 'queued' and run_at <= now()) or (status = 'running' and locked_at < now() - interval '10 minutes')
    order by run_at limit max_jobs for update skip locked
  )
  update public.scheduled_jobs j
     set status = 'running', attempts = j.attempts + 1, locked_at = now(), updated_at = now()
    from c where j.id = c.id
  returning j.*;
end $$;
revoke all on function public.claim_due_jobs(int) from public, anon, authenticated;
grant execute on function public.claim_due_jobs(int) to service_role;