-- Add explicit all-day leave metadata and let linked stylists read only their
-- own branch assignment rows. This is additive to the staff foundation.
alter table public.staff_schedule_exceptions
  add column is_all_day boolean not null default false;
grant insert (is_all_day) on public.staff_schedule_exceptions to authenticated;

create policy staff_branch_assignments_select_linked_member on public.staff_branch_assignments for select to authenticated
  using (
    private.has_org_role(organization_id, array['stylist_therapist'])
    and private.has_branch_access(organization_id, branch_id)
    and exists (
      select 1 from public.staff_profiles p
      where p.organization_id = staff_branch_assignments.organization_id
        and p.id = staff_branch_assignments.staff_id
        and p.user_profile_id = private.current_user_profile_id()
    )
  );

create or replace function public.create_staff_schedule_exception(
  p_organization_id uuid,
  p_branch_id uuid,
  p_staff_id uuid,
  p_exception_type text,
  p_start_date date,
  p_end_date date,
  p_is_all_day boolean,
  p_start_time time,
  p_end_time time,
  p_reason text
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  branch_zone text;
  start_at timestamptz;
  end_at timestamptz;
  new_exception_id uuid;
begin
  if auth.uid() is null then
    raise exception using errcode = '28000', message = 'Authentication required';
  end if;
  if p_start_date > p_end_date then
    raise exception using errcode = '22023', message = 'End date must be on or after start date';
  end if;
  select b.time_zone into branch_zone from public.branches b
  where b.organization_id = p_organization_id and b.id = p_branch_id;
  if branch_zone is null then
    raise exception using errcode = '23503', message = 'Branch is not available';
  end if;
  if p_is_all_day then
    if p_start_time is not null or p_end_time is not null then
      raise exception using errcode = '22023', message = 'All-day schedule exceptions cannot include times';
    end if;
    start_at := p_start_date::timestamp at time zone branch_zone;
    end_at := (p_end_date + 1)::timestamp at time zone branch_zone;
  else
    if p_start_time is null or p_end_time is null then
      raise exception using errcode = '22023', message = 'Start and end times are required';
    end if;
    start_at := (p_start_date + p_start_time) at time zone branch_zone;
    end_at := (p_end_date + p_end_time) at time zone branch_zone;
  end if;
  if end_at <= start_at then
    raise exception using errcode = '22023', message = 'Schedule exception end must be after its start';
  end if;
  if not exists (
    select 1 from public.staff_branch_assignments a
    where a.organization_id = p_organization_id and a.branch_id = p_branch_id and a.staff_id = p_staff_id
      and a.active_from <= p_end_date and (a.active_until is null or a.active_until >= p_start_date)
  ) then
    raise exception using errcode = '23514', message = 'Staff assignment must cover the exception dates';
  end if;
  insert into public.staff_schedule_exceptions (
    organization_id, branch_id, staff_id, exception_type, is_all_day, starts_at, ends_at, reason
  ) values (
    p_organization_id, p_branch_id, p_staff_id, p_exception_type, p_is_all_day, start_at, end_at, coalesce(p_reason, '')
  ) returning id into new_exception_id;
  return new_exception_id;
end;
$$;
revoke all on function public.create_staff_schedule_exception(uuid, uuid, uuid, text, date, date, boolean, time, time, text) from public, anon, authenticated;
grant execute on function public.create_staff_schedule_exception(uuid, uuid, uuid, text, date, date, boolean, time, time, text) to authenticated;

create or replace function private.audit_staff_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
  target_branch uuid;
  target_staff uuid;
  event text;
  details jsonb := '{}'::jsonb;
begin
  if actor_id is null then
    raise exception using errcode = '28000', message = 'Authenticated actor required';
  end if;
  event := replace(tg_table_name, '_', '.') || '.' || lower(tg_op);
  if tg_table_name = 'staff_profiles' then
    target_staff := new.id;
    details := jsonb_build_object('status', new.status, 'job_title', new.job_title);
  else
    target_staff := new.staff_id;
  end if;
  if tg_table_name = 'staff_branch_assignments' then
    target_branch := new.branch_id;
    details := jsonb_build_object('active_from', new.active_from, 'active_until', new.active_until);
  elsif tg_table_name = 'staff_schedule_rules' then
    target_branch := new.branch_id;
    details := jsonb_build_object('day_of_week', new.day_of_week, 'is_day_off', new.is_day_off, 'break_count', jsonb_array_length(new.breaks));
  elsif tg_table_name = 'staff_schedule_exceptions' then
    target_branch := new.branch_id;
    details := jsonb_build_object('exception_type', new.exception_type, 'is_all_day', new.is_all_day, 'starts_at', new.starts_at, 'ends_at', new.ends_at, 'status', new.status);
  end if;
  insert into public.audit_logs (
    organization_id, branch_id, actor_auth_user_id, event_name, entity_type, entity_id, details
  ) values (new.organization_id, target_branch, actor_id, event, tg_table_name, target_staff, details);
  return new;
end;
$$;
revoke all on function private.audit_staff_change() from public, anon, authenticated;
