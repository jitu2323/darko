create table public.memory_entries (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  category text not null check (category in ('owner_preferences','company','brand','projects','clients','processes','technical','decisions','active_tasks')),
  content text not null check (char_length(content) between 1 and 2000),
  source text not null default 'owner' check (source in ('owner','darko')),
  verification text not null default 'verified' check (verification in ('verified','unverified')),
  project_id uuid references public.projects(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.memory_entries(owner_id, category, updated_at desc);
alter table public.memory_entries enable row level security;
create policy "owner all" on public.memory_entries for all
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

-- Anything DARKO writes starts UNVERIFIED, whatever the caller asks for. Only the owner promotes it.
create function public.memory_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.source = 'darko' then new.verification := 'unverified'; end if;
  return new;
end $$;
create trigger memory_guard_trg before insert on public.memory_entries
  for each row execute function public.memory_guard();