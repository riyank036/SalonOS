-- Resolve a linked employee using a narrow SECURITY DEFINER predicate to
-- avoid recursion between staff profile and assignment RLS policies.
create or replace function private.is_current_staff_profile(target_organization uuid, target_staff uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.staff_profiles p
    where p.organization_id = target_organization
      and p.id = target_staff
      and p.user_profile_id = (select private.current_user_profile_id())
  );
$$;
revoke all on function private.is_current_staff_profile(uuid, uuid) from public, anon, authenticated;
grant execute on function private.is_current_staff_profile(uuid, uuid) to authenticated;

drop policy staff_branch_assignments_select_linked_member on public.staff_branch_assignments;
create policy staff_branch_assignments_select_linked_member on public.staff_branch_assignments for select to authenticated
  using (
    private.has_org_role(organization_id, array['stylist_therapist'])
    and private.has_branch_access(organization_id, branch_id)
    and private.is_current_staff_profile(organization_id, staff_id)
  );
