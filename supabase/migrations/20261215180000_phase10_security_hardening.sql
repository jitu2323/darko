-- DARKO Phase 10: database-backed per-user API rate limits.
-- Apply only after the Phase 1/4 and Phase 6 migrations on dedicated DARKO Supabase.

begin;

create table if not exists public.api_rate_limits (
  user_id uuid not null references auth.users(id) on delete cascade,
  route_key text not null check (route_key in ('chat')),
  window_started_at timestamptz not null,
  request_count integer not null default 0 check (request_count >= 0),
  primary key (user_id, route_key, window_started_at)
);

create index if not exists api_rate_limits_window_idx
  on public.api_rate_limits (window_started_at);

alter table public.api_rate_limits enable row level security;
revoke all on public.api_rate_limits from public, anon, authenticated;
grant all on public.api_rate_limits to service_role;

-- Authenticated users can consume a limit but cannot read or mutate counter rows.
create or replace function public.consume_api_rate_limit(
  p_route_key text,
  p_limit integer default 20
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  current_user_id uuid := auth.uid();
  current_window timestamptz := pg_catalog.date_trunc('minute', pg_catalog.now());
  current_count integer;
begin
  if current_user_id is null then
    return false;
  end if;

  if p_route_key is null or p_route_key <> 'chat' or p_limit is null or p_limit < 1 or p_limit > 100 then
    raise exception 'Invalid rate limit parameters';
  end if;

  insert into public.api_rate_limits (user_id, route_key, window_started_at, request_count)
  values (current_user_id, p_route_key, current_window, 1)
  on conflict (user_id, route_key, window_started_at)
  do update set request_count = public.api_rate_limits.request_count + 1
  returning request_count into current_count;

  return current_count <= p_limit;
end;
$$;

-- Scheduled worker removes old counters so the table remains bounded.
create or replace function public.cleanup_api_rate_limits()
returns integer
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  deleted_count integer;
begin
  delete from public.api_rate_limits
  where window_started_at < pg_catalog.now() - interval '2 days';
  get diagnostics deleted_count = row_count;
  return deleted_count;
end;
$$;

revoke all on function public.consume_api_rate_limit(text, integer) from public, anon;
revoke all on function public.cleanup_api_rate_limits() from public, anon, authenticated;
grant execute on function public.consume_api_rate_limit(text, integer) to authenticated;
grant execute on function public.cleanup_api_rate_limits() to service_role;

commit;
