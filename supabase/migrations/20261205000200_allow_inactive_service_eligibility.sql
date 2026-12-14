-- Inactive eligibility rows are historical state and must remain writable when
-- branch availability is disabled. Only active rows require a live assignment.
create or replace function private.validate_staff_service_eligibility()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'active' then
    if not exists (
      select 1 from public.branch_services bs
      where bs.organization_id = new.organization_id
        and bs.branch_id = new.branch_id
        and bs.service_id = new.service_id
        and bs.is_enabled
    ) then
      raise exception using errcode = '23514', message = 'Service must be enabled at the assigned branch';
    end if;
    if not exists (
      select 1 from public.staff_profiles p
      join public.staff_branch_assignments a
        on a.organization_id = p.organization_id and a.staff_id = p.id
      join public.branches b on b.organization_id = a.organization_id and b.id = a.branch_id
      where p.organization_id = new.organization_id
        and p.id = new.staff_id
        and p.status = 'active'
        and a.branch_id = new.branch_id
        and a.active_from <= (now() at time zone b.time_zone)::date
        and (a.active_until is null or a.active_until >= (now() at time zone b.time_zone)::date)
    ) then
      raise exception using errcode = '23514', message = 'Staff must be active and assigned to the branch';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.validate_staff_service_eligibility() from public, anon, authenticated;
