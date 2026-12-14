-- Reception needs the limited provider names used for booking without access to
-- full staff contact/profile rows. The create command still rechecks everything.
begin;

create or replace function public.list_eligible_appointment_staff(
  p_organization_id uuid,
  p_branch_id uuid,
  p_business_date date,
  p_service_ids uuid[]
)
returns table(service_id uuid, staff_id uuid, staff_name text)
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if auth.uid() is null
    or not private.has_org_role(p_organization_id, array['organization_owner','organization_admin','branch_manager','receptionist'])
    or not private.has_branch_access(p_organization_id, p_branch_id)
    or p_business_date is null
    or coalesce(cardinality(p_service_ids), 0) not between 1 and 10
    or (select count(distinct id) from unnest(p_service_ids) as requested(id)) <> cardinality(p_service_ids) then
    raise exception using errcode = '42501', message = 'Appointment provider options are not available';
  end if;
  return query
  select e.service_id, sp.id, sp.display_name
  from public.staff_service_eligibility e
  join public.staff_profiles sp on sp.organization_id = e.organization_id and sp.id = e.staff_id
  join public.staff_branch_assignments a on a.organization_id = e.organization_id
    and a.branch_id = e.branch_id and a.staff_id = e.staff_id
  join public.branch_services bs on bs.organization_id = e.organization_id
    and bs.branch_id = e.branch_id and bs.service_id = e.service_id and bs.is_enabled
  join public.services s on s.organization_id = e.organization_id and s.id = e.service_id and s.status = 'active'
  where e.organization_id = p_organization_id and e.branch_id = p_branch_id
    and e.service_id = any(p_service_ids) and e.status = 'active' and sp.status = 'active'
    and a.active_from <= p_business_date and (a.active_until is null or a.active_until >= p_business_date)
  order by e.service_id, sp.display_name;
end;
$$;
revoke all on function public.list_eligible_appointment_staff(uuid, uuid, date, uuid[]) from public, anon, authenticated;
grant execute on function public.list_eligible_appointment_staff(uuid, uuid, date, uuid[]) to authenticated;

commit;
