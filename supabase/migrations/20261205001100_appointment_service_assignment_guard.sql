-- An unassigned service may exist only while a checked-in walk-in waits in queue.
begin;

create or replace function private.assert_appointment_service_assigned_before_start()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'in_service' and old.status is distinct from new.status and new.staff_id is null then
    raise exception using errcode = 'P0001', message = 'APPOINTMENT_SERVICE_UNASSIGNED';
  end if;
  return new;
end;
$$;
revoke all on function private.assert_appointment_service_assigned_before_start() from public, anon, authenticated;
create trigger appointment_service_assignment_required_before_start
  before update of status on public.appointment_services
  for each row execute function private.assert_appointment_service_assigned_before_start();

commit;
