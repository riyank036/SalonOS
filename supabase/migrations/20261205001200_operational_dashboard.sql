-- Return only aggregate current-branch staff availability. Reception roles do
-- not receive direct access to schedules, leave reasons, or booking slots.
begin;

create or replace function private.current_branch_staff_availability(
  p_organization_id uuid,
  p_branch_id uuid,
  p_at timestamptz
)
returns table(on_shift_count integer, available_count integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null
    or not private.has_branch_access(p_organization_id, p_branch_id)
    or not private.has_org_role(
      p_organization_id,
      array['organization_owner', 'organization_admin', 'branch_manager', 'receptionist']
    ) then
    raise exception using errcode = '42501', message = 'Staff availability is not available';
  end if;

  if p_at is null or not exists (
    select 1 from public.branches b
    where b.organization_id = p_organization_id and b.id = p_branch_id and b.status = 'active'
  ) then
    raise exception using errcode = '42501', message = 'Staff availability is not available';
  end if;

  return query
  with branch_clock as (
    select b.time_zone,
      timezone(b.time_zone, p_at) as local_now,
      h.is_closed,
      h.opens_at,
      h.closes_at
    from public.branches b
    join public.branch_business_hours h
      on h.organization_id = b.organization_id
      and h.branch_id = b.id
      and h.day_of_week = extract(dow from timezone(b.time_zone, p_at))::smallint
    where b.organization_id = p_organization_id and b.id = p_branch_id and b.status = 'active'
  ), on_shift as (
    select sp.id as staff_id
    from branch_clock bc
    join public.staff_branch_assignments a
      on a.organization_id = p_organization_id and a.branch_id = p_branch_id
      and a.active_from <= bc.local_now::date
      and (a.active_until is null or a.active_until >= bc.local_now::date)
    join public.staff_profiles sp
      on sp.organization_id = a.organization_id and sp.id = a.staff_id and sp.status = 'active'
    join public.staff_schedule_rules r
      on r.organization_id = a.organization_id and r.branch_id = a.branch_id and r.staff_id = a.staff_id
      and r.day_of_week = extract(dow from bc.local_now)::smallint
    where not bc.is_closed
      and bc.opens_at <= bc.local_now::time and bc.local_now::time < bc.closes_at
      and not r.is_day_off
      and r.opens_at <= bc.local_now::time and bc.local_now::time < r.closes_at
      and not exists (
        select 1
        from jsonb_array_elements(r.breaks) as break_item(value)
        where (break_item.value->>'starts_at')::time <= bc.local_now::time
          and bc.local_now::time < (break_item.value->>'ends_at')::time
      )
      and not exists (
        select 1 from public.staff_schedule_exceptions e
        where e.organization_id = a.organization_id and e.branch_id = a.branch_id
          and e.staff_id = a.staff_id and e.status = 'active'
          and e.starts_at <= p_at and p_at < e.ends_at
      )
  )
  select count(*)::integer,
    count(*) filter (where not exists (
      select 1 from public.staff_booking_slots s
      where s.organization_id = p_organization_id and s.branch_id = p_branch_id
        and s.staff_id = on_shift.staff_id and s.status = 'active'
        and s.starts_at <= p_at and p_at < s.ends_at
    ))::integer
  from on_shift;
end;
$$;

revoke all on function private.current_branch_staff_availability(uuid, uuid, timestamptz)
  from public, anon, authenticated;
grant execute on function private.current_branch_staff_availability(uuid, uuid, timestamptz)
  to authenticated;

-- PostgREST may call this invoker-rights entry point. The privileged aggregate
-- itself remains in the unexposed private schema and independently checks scope.
create or replace function public.get_branch_staff_availability(
  p_organization_id uuid,
  p_branch_id uuid,
  p_at timestamptz
)
returns table(on_shift_count integer, available_count integer)
language sql
stable
security invoker
set search_path = ''
as $$
  select * from private.current_branch_staff_availability(p_organization_id, p_branch_id, p_at);
$$;

revoke all on function public.get_branch_staff_availability(uuid, uuid, timestamptz)
  from public, anon, authenticated;
grant execute on function public.get_branch_staff_availability(uuid, uuid, timestamptz)
  to authenticated;

comment on function private.current_branch_staff_availability(uuid, uuid, timestamptz)
  is 'Privileged but actor-checked aggregate; returns only on-shift and available staff counts for a permitted branch.';
comment on function public.get_branch_staff_availability(uuid, uuid, timestamptz)
  is 'Authenticated invoker-rights API wrapper for a minimized branch availability aggregate.';

commit;
