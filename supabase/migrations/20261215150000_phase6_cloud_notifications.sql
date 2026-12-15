-- DARKO Phase 6: cloud job queue and private in-app notifications.
-- Apply only after Phase 1/4 migrations on a dedicated DARKO Supabase project.

begin;

create table if not exists public.agent_jobs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  owner_id uuid not null references auth.users(id) on delete restrict,
  job_type text not null check (job_type in ('notification.task_deadline')),
  payload jsonb not null default '{}'::jsonb check (jsonb_typeof(payload) = 'object'),
  dedupe_key text not null unique check (char_length(dedupe_key) between 8 and 240),
  status text not null default 'queued' check (status in ('queued', 'running', 'completed', 'failed')),
  attempts integer not null default 0 check (attempts >= 0),
  max_attempts integer not null default 3 check (max_attempts between 1 and 5),
  available_at timestamptz not null default pg_catalog.now(),
  locked_at timestamptz,
  last_error text check (last_error is null or char_length(last_error) <= 1000),
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  constraint agent_jobs_lock_state check (
    (status = 'running' and locked_at is not null)
    or (status <> 'running' and locked_at is null)
  )
);

create index if not exists agent_jobs_due_idx
  on public.agent_jobs (available_at, created_at)
  where status = 'queued';
create index if not exists agent_jobs_owner_created_idx
  on public.agent_jobs (owner_id, created_at desc);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  owner_id uuid not null references auth.users(id) on delete restrict,
  notification_type text not null check (notification_type in ('task_due_soon', 'task_overdue')),
  title text not null check (char_length(btrim(title)) between 1 and 160),
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  href text not null default '/tasks' check (href like '/%'),
  dedupe_key text not null unique check (char_length(dedupe_key) between 8 and 240),
  is_read boolean not null default false,
  read_at timestamptz,
  created_at timestamptz not null default pg_catalog.now(),
  constraint notifications_read_state check (
    (is_read = false and read_at is null)
    or (is_read = true and read_at is not null)
  )
);

create index if not exists notifications_owner_unread_idx
  on public.notifications (owner_id, created_at desc)
  where is_read = false;
create index if not exists notifications_org_created_idx
  on public.notifications (organization_id, created_at desc);

create or replace function public.set_notification_read_at()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  if new.is_read is distinct from old.is_read then
    new.read_at := case when new.is_read then pg_catalog.now() else null end;
  end if;
  return new;
end;
$$;

drop trigger if exists notifications_set_read_at on public.notifications;
create trigger notifications_set_read_at
before update of is_read on public.notifications
for each row execute function public.set_notification_read_at();

alter table public.agent_jobs enable row level security;
alter table public.notifications enable row level security;

drop policy if exists notifications_select_owner on public.notifications;
create policy notifications_select_owner on public.notifications
for select to authenticated
using (owner_id = (select auth.uid()));

drop policy if exists notifications_update_owner on public.notifications;
create policy notifications_update_owner on public.notifications
for update to authenticated
using (owner_id = (select auth.uid()))
with check (owner_id = (select auth.uid()));

revoke all on public.agent_jobs, public.notifications from anon, authenticated;
grant select on public.notifications to authenticated;
grant update (is_read) on public.notifications to authenticated;

-- Trusted scheduled worker only: enqueue one notification job per task deadline.
create or replace function public.enqueue_task_deadline_jobs()
returns integer
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  inserted_count integer;
begin
  insert into public.agent_jobs (
    organization_id, owner_id, job_type, payload, dedupe_key
  )
  select
    t.organization_id,
    o.owner_id,
    'notification.task_deadline',
    pg_catalog.jsonb_build_object(
      'task_id', t.id,
      'task_title', t.title,
      'due_date', t.due_date,
      'task_status', t.status,
      'notification_type', case when t.due_date < current_date then 'task_overdue' else 'task_due_soon' end
    ),
    'task-deadline:' || t.id::text || ':' || t.due_date::text
  from public.tasks t
  join public.organizations o on o.id = t.organization_id
  where t.due_date is not null
    and t.due_date <= (pg_catalog.timezone('Asia/Dhaka', pg_catalog.now())::date + 1)
    and t.status <> 'done'
  on conflict (dedupe_key) do nothing;

  get diagnostics inserted_count = row_count;
  return inserted_count;
end;
$$;

-- Atomic claim prevents two overlapping cron invocations processing one job.
create or replace function public.claim_due_jobs(p_limit integer default 10)
returns setof public.agent_jobs
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  return query
  with picked as (
    select id
    from public.agent_jobs
    where status = 'queued' and available_at <= pg_catalog.now()
    order by available_at, created_at
    for update skip locked
    limit least(greatest(coalesce(p_limit, 10), 1), 25)
  )
  update public.agent_jobs j
  set status = 'running',
      attempts = j.attempts + 1,
      locked_at = pg_catalog.now(),
      updated_at = pg_catalog.now()
  from picked
  where j.id = picked.id
  returning j.*;
end;
$$;

-- Vercel Free invokes this worker daily; retry after one day, then two days. Third failure is terminal.
create or replace function public.settle_job(
  p_job_id uuid,
  p_success boolean,
  p_error text default null
)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  final_status text;
begin
  update public.agent_jobs
  set status = case
        when p_success then 'completed'
        when attempts >= max_attempts then 'failed'
        else 'queued'
      end,
      available_at = case
        when p_success or attempts >= max_attempts then available_at
        when attempts = 1 then pg_catalog.now() + interval '1 day'
        else pg_catalog.now() + interval '2 days'
      end,
      locked_at = null,
      last_error = case when p_success then null else left(coalesce(p_error, 'Job failed'), 1000) end,
      updated_at = pg_catalog.now()
  where id = p_job_id and status = 'running'
  returning status into final_status;

  if final_status is null then
    raise exception 'Job not found or is not running';
  end if;
  return final_status;
end;
$$;

revoke all on function public.enqueue_task_deadline_jobs() from public, anon, authenticated;
revoke all on function public.claim_due_jobs(integer) from public, anon, authenticated;
revoke all on function public.settle_job(uuid, boolean, text) from public, anon, authenticated;
grant execute on function public.enqueue_task_deadline_jobs() to service_role;
grant execute on function public.claim_due_jobs(integer) to service_role;
grant execute on function public.settle_job(uuid, boolean, text) to service_role;
grant all on public.agent_jobs, public.notifications to service_role;

commit;
