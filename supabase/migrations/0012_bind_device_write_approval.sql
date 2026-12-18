-- A write_file task must be bound to the exact owner-approved operation, parameters,
-- device and path. A different pending approval cannot be reused to release this task.
create or replace function public.device_tasks_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.op = 'write_file' then
    if new.approval_id is null then
      raise exception 'write_file requires an approval request';
    end if;

    if not exists (
      select 1
      from public.approvals a
      join public.devices d on d.id = new.device_id and d.owner_id = new.owner_id
      where a.id = new.approval_id
        and a.owner_id = new.owner_id
        and a.status = 'pending'
        and a.requested_by = 'DEVICES (owner request)'
        and a.action = 'Write a file on ' || d.name
        and a.target_resource = d.name || ': ' || (new.params ->> 'path')
        and a.payload = jsonb_build_object('op', new.op, 'params', new.params)
    ) then
      raise exception 'write_file approval does not match this exact device task';
    end if;

    new.status := 'awaiting_approval';
  else
    if new.approval_id is not null then
      raise exception 'read-only device tasks must not reference an approval';
    end if;
    new.status := 'queued';
  end if;

  return new;
end;
$$;
