-- Approval integrity: content is frozen, decisions are final, every decision is logged by the database itself.
alter table public.approvals add column decided_by uuid references auth.users(id);

create function public.approvals_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.status <> 'pending' then
    raise exception 'A decided approval cannot be changed';
  end if;
  if new.owner_id <> old.owner_id or new.requested_by <> old.requested_by or new.action <> old.action
     or new.reason <> old.reason or new.target_resource is distinct from old.target_resource
     or new.payload is distinct from old.payload or new.risks is distinct from old.risks
     or new.created_at <> old.created_at then
    raise exception 'Approval content is immutable';
  end if;
  new.decided_at := now();
  new.decided_by := auth.uid();
  return new;
end $$;
create trigger approvals_guard_trg before update on public.approvals
  for each row execute function public.approvals_guard();

create function public.approvals_log() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.activity_logs (owner_id, actor, event, detail)
  values (new.owner_id, 'owner', 'approval.' || new.status,
          jsonb_build_object('approval_id', new.id, 'action', new.action, 'requested_by', new.requested_by));
  return new;
end $$;
create trigger approvals_log_trg after update on public.approvals
  for each row when (old.status = 'pending' and new.status <> 'pending')
  execute function public.approvals_log();

create function public.approvals_log_request() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.activity_logs (owner_id, actor, event, detail)
  values (new.owner_id, new.requested_by, 'approval.requested',
          jsonb_build_object('approval_id', new.id, 'action', new.action));
  return new;
end $$;
create trigger approvals_log_request_trg after insert on public.approvals
  for each row execute function public.approvals_log_request();