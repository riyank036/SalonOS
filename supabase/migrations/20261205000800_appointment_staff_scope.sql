-- Keep staff schedule reads limited to the stylist's own assigned service rows.
-- Return only the customer name needed as appointment context, never contact data.
begin;

create or replace function private.can_read_appointment_service(
  target_org uuid, target_branch uuid, target_appointment uuid, target_staff uuid
)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select (
    private.can_read_appointment(target_org, target_branch, target_appointment)
    and not private.has_org_role(target_org, array['stylist_therapist'])
  ) or (
    private.has_org_role(target_org, array['stylist_therapist'])
    and private.has_branch_access(target_org, target_branch)
    and exists (
      select 1 from public.staff_profiles sp
      where sp.organization_id = target_org and sp.id = target_staff
        and sp.user_profile_id = private.current_user_profile_id() and sp.status = 'active'
    )
  );
$$;
revoke all on function private.can_read_appointment_service(uuid, uuid, uuid, uuid) from public, anon;
grant execute on function private.can_read_appointment_service(uuid, uuid, uuid, uuid) to authenticated;

create or replace function public.get_appointment_customer_names(p_organization_id uuid, p_branch_id uuid, p_business_date date)
returns table(appointment_id uuid, customer_name text)
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not private.has_branch_access(p_organization_id, p_branch_id)
    or not private.has_org_role(p_organization_id, array['organization_owner','organization_admin','branch_manager','receptionist','stylist_therapist']) then
    raise exception using errcode = '42501', message = 'Appointment customer context is not available';
  end if;
  return query
  select a.id, c.display_name
  from public.appointments a
  join public.customers c on c.organization_id = a.organization_id and c.id = a.customer_id
  where a.organization_id = p_organization_id and a.branch_id = p_branch_id
    and a.business_date = p_business_date
    and private.can_read_appointment(a.organization_id, a.branch_id, a.id);
end;
$$;
revoke all on function public.get_appointment_customer_names(uuid, uuid, date) from public, anon, authenticated;
grant execute on function public.get_appointment_customer_names(uuid, uuid, date) to authenticated;

drop policy if exists appointment_services_select_scope on public.appointment_services;
create policy appointment_services_select_scope on public.appointment_services for select to authenticated
  using (private.can_read_appointment_service(organization_id, branch_id, appointment_id, staff_id));

drop policy if exists appointment_status_events_select_scope on public.appointment_status_events;
create policy appointment_status_events_select_scope on public.appointment_status_events for select to authenticated
  using (private.can_read_appointment(organization_id, branch_id, appointment_id)
    and not private.has_org_role(organization_id, array['stylist_therapist']));

commit;
