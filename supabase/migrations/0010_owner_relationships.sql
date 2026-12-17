-- Enforce same-owner relationships even for server/service-role writes.
-- RLS protects reads; these triggers protect relational integrity across every writer.
create or replace function public.enforce_owner_relationships()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'tasks' then
    if new.project_id is not null and not exists (
      select 1 from public.projects p
      where p.id = new.project_id and p.owner_id = new.owner_id
    ) then
      raise exception 'task project must belong to the same owner' using errcode = '23503';
    end if;

  elsif tg_table_name = 'proposals' then
    if new.client_id is not null and not exists (
      select 1 from public.clients c
      where c.id = new.client_id and c.owner_id = new.owner_id
    ) then
      raise exception 'proposal client must belong to the same owner' using errcode = '23503';
    end if;
    if new.lead_id is not null and not exists (
      select 1 from public.leads l
      where l.id = new.lead_id and l.owner_id = new.owner_id
    ) then
      raise exception 'proposal lead must belong to the same owner' using errcode = '23503';
    end if;

  elsif tg_table_name = 'transactions' then
    if new.project_id is not null and not exists (
      select 1 from public.projects p
      where p.id = new.project_id and p.owner_id = new.owner_id
    ) then
      raise exception 'transaction project must belong to the same owner' using errcode = '23503';
    end if;

  elsif tg_table_name = 'messages' then
    if not exists (
      select 1 from public.conversations c
      where c.id = new.conversation_id and c.owner_id = new.owner_id
    ) then
      raise exception 'message conversation must belong to the same owner' using errcode = '23503';
    end if;

  elsif tg_table_name = 'device_tasks' then
    if not exists (
      select 1 from public.devices d
      where d.id = new.device_id and d.owner_id = new.owner_id
    ) then
      raise exception 'device task device must belong to the same owner' using errcode = '23503';
    end if;
    if new.approval_id is not null and not exists (
      select 1 from public.approvals a
      where a.id = new.approval_id and a.owner_id = new.owner_id
    ) then
      raise exception 'device task approval must belong to the same owner' using errcode = '23503';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists tasks_owner_relationships_trg on public.tasks;
create trigger tasks_owner_relationships_trg
before insert or update of owner_id, project_id on public.tasks
for each row execute function public.enforce_owner_relationships();

drop trigger if exists proposals_owner_relationships_trg on public.proposals;
create trigger proposals_owner_relationships_trg
before insert or update of owner_id, client_id, lead_id on public.proposals
for each row execute function public.enforce_owner_relationships();

drop trigger if exists transactions_owner_relationships_trg on public.transactions;
create trigger transactions_owner_relationships_trg
before insert or update of owner_id, project_id on public.transactions
for each row execute function public.enforce_owner_relationships();

drop trigger if exists messages_owner_relationships_trg on public.messages;
create trigger messages_owner_relationships_trg
before insert or update of owner_id, conversation_id on public.messages
for each row execute function public.enforce_owner_relationships();

drop trigger if exists device_tasks_owner_relationships_trg on public.device_tasks;
create trigger device_tasks_owner_relationships_trg
before insert or update of owner_id, device_id, approval_id on public.device_tasks
for each row execute function public.enforce_owner_relationships();

create index if not exists tasks_project_id_idx on public.tasks(project_id) where project_id is not null;
create index if not exists proposals_client_id_idx on public.proposals(client_id) where client_id is not null;
create index if not exists proposals_lead_id_idx on public.proposals(lead_id) where lead_id is not null;
create index if not exists transactions_project_id_idx on public.transactions(project_id) where project_id is not null;

-- Keep the trigger-only SECURITY DEFINER function out of the Data API immediately.
revoke all on function public.enforce_owner_relationships() from PUBLIC, anon, authenticated, service_role;
