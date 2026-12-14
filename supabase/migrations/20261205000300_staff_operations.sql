-- Staff operations extend the profile and assignment records already used by
-- the service catalogue. No duplicate staff identity tables are introduced.

alter table public.staff_profiles
  add column job_title text,
  add column email text,
  add column phone text,
  add constraint staff_profiles_job_title_length check (job_title is null or length(job_title) <= 80),
  add constraint staff_profiles_email_format check (
    email is null or (length(email) <= 254 and email = lower(email) and position('@' in email) > 1)
  ),
  add constraint staff_profiles_phone_length check (phone is null or length(btrim(phone)) between 7 and 30),
  add constraint staff_profiles_org_user_membership_fk
    foreign key (organization_id, user_profile_id)
    references public.organization_memberships(organization_id, user_profile_id) on delete restrict;

create table public.staff_schedule_rules (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  branch_id uuid not null,
  staff_id uuid not null,
  day_of_week smallint not null check (day_of_week between 0 and 6),
  is_day_off boolean not null default false,
  opens_at time,
  closes_at time,
  breaks jsonb not null default '[]'::jsonb check (jsonb_typeof(breaks) = 'array'),
  created_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
  updated_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, branch_id, staff_id, day_of_week),
  unique (organization_id, branch_id, staff_id, id),
  foreign key (organization_id, branch_id, staff_id)
    references public.staff_branch_assignments(organization_id, branch_id, staff_id) on delete restrict,
  check (
    (is_day_off and opens_at is null and closes_at is null and breaks = '[]'::jsonb)
    or (not is_day_off and opens_at is not null and closes_at is not null and opens_at < closes_at)
  )
);
create index staff_schedule_rules_branch_day_idx
  on public.staff_schedule_rules(organization_id, branch_id, day_of_week, staff_id);

create table public.staff_schedule_exceptions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  branch_id uuid not null,
  staff_id uuid not null,
  exception_type text not null check (exception_type in ('leave', 'unavailable', 'training')),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'active' check (status in ('active', 'cancelled')),
  reason text not null default '' check (length(reason) <= 500),
  created_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
  updated_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (organization_id, branch_id, staff_id)
    references public.staff_branch_assignments(organization_id, branch_id, staff_id) on delete restrict,
  check (starts_at < ends_at)
);
create index staff_schedule_exceptions_lookup_idx
  on public.staff_schedule_exceptions(organization_id, branch_id, staff_id, starts_at, ends_at)
  where status = 'active';

create trigger staff_schedule_rules_set_updated_at before update on public.staff_schedule_rules
  for each row execute function private.set_catalog_updated_at();
create trigger staff_schedule_exceptions_set_updated_at before update on public.staff_schedule_exceptions
  for each row execute function private.set_catalog_updated_at();

alter table public.staff_schedule_rules enable row level security;
alter table public.staff_schedule_exceptions enable row level security;
revoke all on public.staff_schedule_rules, public.staff_schedule_exceptions from anon, authenticated;
grant select on public.staff_schedule_rules, public.staff_schedule_exceptions to authenticated;
grant insert (organization_id, branch_id, staff_id, day_of_week, is_day_off, opens_at, closes_at, breaks)
  on public.staff_schedule_rules to authenticated;
grant update (is_day_off, opens_at, closes_at, breaks) on public.staff_schedule_rules to authenticated;
grant insert (organization_id, branch_id, staff_id, exception_type, starts_at, ends_at, status, reason)
  on public.staff_schedule_exceptions to authenticated;
grant update (status) on public.staff_schedule_exceptions to authenticated;
grant update (active_from, active_until) on public.staff_branch_assignments to authenticated;
grant update (display_name, status, job_title, email, phone) on public.staff_profiles to authenticated;
grant insert (job_title, email, phone) on public.staff_profiles to authenticated;

create policy staff_schedule_rules_select_scope on public.staff_schedule_rules for select to authenticated
  using (
    (private.has_org_role(organization_id, array['organization_owner', 'organization_admin']))
    or (private.has_org_role(organization_id, array['branch_manager']) and private.has_branch_access(organization_id, branch_id))
    or (
      private.has_org_role(organization_id, array['stylist_therapist'])
      and private.has_branch_access(organization_id, branch_id)
      and exists (
        select 1 from public.staff_profiles p
        where p.organization_id = staff_schedule_rules.organization_id
          and p.id = staff_schedule_rules.staff_id
          and p.user_profile_id = private.current_user_profile_id()
      )
    )
  );
create policy staff_profiles_select_linked_member on public.staff_profiles for select to authenticated
  using (
    private.has_org_role(organization_id, array['stylist_therapist'])
    and user_profile_id = private.current_user_profile_id()
  );
create policy staff_schedule_rules_insert_managers on public.staff_schedule_rules for insert to authenticated
  with check (
    private.has_org_role(organization_id, array['organization_owner', 'organization_admin'])
    or (private.has_org_role(organization_id, array['branch_manager']) and private.has_branch_access(organization_id, branch_id))
  );
create policy staff_schedule_rules_update_managers on public.staff_schedule_rules for update to authenticated
  using (
    private.has_org_role(organization_id, array['organization_owner', 'organization_admin'])
    or (private.has_org_role(organization_id, array['branch_manager']) and private.has_branch_access(organization_id, branch_id))
  )
  with check (
    private.has_org_role(organization_id, array['organization_owner', 'organization_admin'])
    or (private.has_org_role(organization_id, array['branch_manager']) and private.has_branch_access(organization_id, branch_id))
  );

create policy staff_schedule_exceptions_select_scope on public.staff_schedule_exceptions for select to authenticated
  using (
    (private.has_org_role(organization_id, array['organization_owner', 'organization_admin']))
    or (private.has_org_role(organization_id, array['branch_manager']) and private.has_branch_access(organization_id, branch_id))
    or (
      private.has_org_role(organization_id, array['stylist_therapist'])
      and private.has_branch_access(organization_id, branch_id)
      and exists (
        select 1 from public.staff_profiles p
        where p.organization_id = staff_schedule_exceptions.organization_id
          and p.id = staff_schedule_exceptions.staff_id
          and p.user_profile_id = private.current_user_profile_id()
      )
    )
  );
create policy staff_schedule_exceptions_insert_managers on public.staff_schedule_exceptions for insert to authenticated
  with check (
    private.has_org_role(organization_id, array['organization_owner', 'organization_admin'])
    or (private.has_org_role(organization_id, array['branch_manager']) and private.has_branch_access(organization_id, branch_id))
  );
create policy staff_schedule_exceptions_update_managers on public.staff_schedule_exceptions for update to authenticated
  using (
    private.has_org_role(organization_id, array['organization_owner', 'organization_admin'])
    or (private.has_org_role(organization_id, array['branch_manager']) and private.has_branch_access(organization_id, branch_id))
  )
  with check (
    private.has_org_role(organization_id, array['organization_owner', 'organization_admin'])
    or (private.has_org_role(organization_id, array['branch_manager']) and private.has_branch_access(organization_id, branch_id))
  );

create or replace function private.validate_staff_schedule_rule()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  branch_hours public.branch_business_hours%rowtype;
  break_item record;
begin
  if new.is_day_off then
    return new;
  end if;
  select * into branch_hours
  from public.branch_business_hours h
  where h.organization_id = new.organization_id
    and h.branch_id = new.branch_id
    and h.day_of_week = new.day_of_week;
  if not found or branch_hours.is_closed
    or new.opens_at < branch_hours.opens_at or new.closes_at > branch_hours.closes_at then
    raise exception using errcode = '23514', message = 'Staff working hours must fall within branch operating hours';
  end if;
  for break_item in
    select value, ordinality from jsonb_array_elements(new.breaks) with ordinality
  loop
    if jsonb_typeof(break_item.value) <> 'object'
      or nullif(break_item.value->>'starts_at', '') is null
      or nullif(break_item.value->>'ends_at', '') is null then
      raise exception using errcode = '23514', message = 'Each break needs a start and end time';
    end if;
    if (break_item.value->>'starts_at')::time >= (break_item.value->>'ends_at')::time
      or (break_item.value->>'starts_at')::time < new.opens_at
      or (break_item.value->>'ends_at')::time > new.closes_at then
      raise exception using errcode = '23514', message = 'Breaks must be inside staff working hours';
    end if;
    if exists (
      select 1 from jsonb_array_elements(new.breaks) with ordinality other
      where other.ordinality < break_item.ordinality
        and (other.value->>'starts_at')::time < (break_item.value->>'ends_at')::time
        and (other.value->>'ends_at')::time > (break_item.value->>'starts_at')::time
    ) then
      raise exception using errcode = '23514', message = 'Staff breaks cannot overlap';
    end if;
  end loop;
  return new;
end;
$$;
revoke all on function private.validate_staff_schedule_rule() from public, anon, authenticated;
create trigger staff_schedule_rules_validate before insert or update on public.staff_schedule_rules
  for each row execute function private.validate_staff_schedule_rule();

create or replace function private.validate_staff_schedule_exception()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'active' and exists (
    select 1 from public.staff_schedule_exceptions e
    where e.organization_id = new.organization_id
      and e.branch_id = new.branch_id
      and e.staff_id = new.staff_id
      and e.status = 'active'
      and e.id <> new.id
      and tstzrange(e.starts_at, e.ends_at, '[)') && tstzrange(new.starts_at, new.ends_at, '[)')
  ) then
    raise exception using errcode = '23514', message = 'This leave or schedule exception overlaps another active entry';
  end if;
  return new;
end;
$$;
revoke all on function private.validate_staff_schedule_exception() from public, anon, authenticated;
create trigger staff_schedule_exceptions_validate before insert or update on public.staff_schedule_exceptions
  for each row execute function private.validate_staff_schedule_exception();

create or replace function public.create_staff_member_for_branch(
  p_organization_id uuid,
  p_branch_id uuid,
  p_display_name text,
  p_job_title text,
  p_email text,
  p_phone text
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  new_staff_id uuid;
  inserted_count integer;
begin
  if auth.uid() is null then
    raise exception using errcode = '28000', message = 'Authentication required';
  end if;
  insert into public.staff_profiles (organization_id, display_name, job_title, email, phone)
  values (p_organization_id, btrim(p_display_name), nullif(btrim(p_job_title), ''),
    nullif(lower(btrim(p_email)), ''), nullif(btrim(p_phone), ''))
  returning id into new_staff_id;
  insert into public.staff_branch_assignments (organization_id, branch_id, staff_id, active_from)
  select p_organization_id, p_branch_id, new_staff_id, (now() at time zone b.time_zone)::date
  from public.branches b
  where b.organization_id = p_organization_id and b.id = p_branch_id and b.status = 'active';
  get diagnostics inserted_count = row_count;
  if inserted_count <> 1 then
    raise exception using errcode = '23503', message = 'Branch assignment was not created';
  end if;
  return new_staff_id;
end;
$$;
revoke all on function public.create_staff_member_for_branch(uuid, uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function public.create_staff_member_for_branch(uuid, uuid, text, text, text, text) to authenticated;

create or replace function public.save_staff_branch_assignments(
  p_organization_id uuid,
  p_staff_id uuid,
  p_branch_ids uuid[]
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  selected_branches uuid[] := coalesce(p_branch_ids, array[]::uuid[]);
  saved_count integer;
begin
  if auth.uid() is null then
    raise exception using errcode = '28000', message = 'Authentication required';
  end if;
  if cardinality(selected_branches) > 100 or (
    select count(*) from (select distinct unnest(selected_branches) as branch_id) unique_branches
  ) <> cardinality(selected_branches) then
    raise exception using errcode = '22023', message = 'Invalid branch assignment list';
  end if;
  if exists (
    select 1 from unnest(selected_branches) requested(branch_id)
    where not exists (
      select 1 from public.branches b
      where b.organization_id = p_organization_id and b.id = requested.branch_id and b.status = 'active'
    )
  ) then
    raise exception using errcode = '23503', message = 'Branch assignment is not available';
  end if;
  update public.staff_branch_assignments a
  set active_until = (now() at time zone b.time_zone)::date
  from public.branches b
  where a.organization_id = p_organization_id
    and a.staff_id = p_staff_id
    and b.organization_id = a.organization_id
    and b.id = a.branch_id
    and (a.active_until is null or a.active_until > (now() at time zone b.time_zone)::date)
    and not (a.branch_id = any(selected_branches));

  update public.staff_service_eligibility e
  set status = 'inactive'
  where e.organization_id = p_organization_id
    and e.staff_id = p_staff_id
    and e.status = 'active'
    and exists (
      select 1 from public.staff_branch_assignments a
      join public.branches b on b.organization_id = a.organization_id and b.id = a.branch_id
      where a.organization_id = e.organization_id
        and a.branch_id = e.branch_id
        and a.staff_id = e.staff_id
        and a.active_until is not null
        and a.active_until <= (now() at time zone b.time_zone)::date
    );

  insert into public.staff_branch_assignments (organization_id, branch_id, staff_id, active_from, active_until)
  select p_organization_id, b.id, p_staff_id, (now() at time zone b.time_zone)::date, null
  from public.branches b where b.organization_id = p_organization_id and b.id = any(selected_branches)
  on conflict (organization_id, branch_id, staff_id) do update
    set active_from = case when public.staff_branch_assignments.active_until is null
      then public.staff_branch_assignments.active_from else excluded.active_from end,
      active_until = null;
  get diagnostics saved_count = row_count;
  return saved_count;
end;
$$;
revoke all on function public.save_staff_branch_assignments(uuid, uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.save_staff_branch_assignments(uuid, uuid, uuid[]) to authenticated;

create or replace function public.save_staff_weekly_schedule(
  p_organization_id uuid,
  p_branch_id uuid,
  p_staff_id uuid,
  p_days jsonb
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  day_entry jsonb;
  day_count integer;
  updated_count integer := 0;
begin
  if auth.uid() is null then
    raise exception using errcode = '28000', message = 'Authentication required';
  end if;
  if jsonb_typeof(p_days) <> 'array' or jsonb_array_length(p_days) <> 7 then
    raise exception using errcode = '22023', message = 'Exactly seven weekday schedules are required';
  end if;
  select count(distinct (entry->>'day_of_week')::integer) into day_count
  from jsonb_array_elements(p_days) entry
  where (entry->>'day_of_week') ~ '^[0-6]$';
  if day_count <> 7 then
    raise exception using errcode = '22023', message = 'A unique schedule is required for each weekday';
  end if;
  if not exists (
    select 1 from public.staff_profiles p
    join public.staff_branch_assignments a
      on a.organization_id = p.organization_id and a.staff_id = p.id
    where p.organization_id = p_organization_id
      and p.id = p_staff_id and p.status = 'active'
      and a.branch_id = p_branch_id and a.active_until is null
  ) then
    raise exception using errcode = '23514', message = 'Active staff must be assigned to this branch';
  end if;
  for day_entry in select value from jsonb_array_elements(p_days)
  loop
    insert into public.staff_schedule_rules (
      organization_id, branch_id, staff_id, day_of_week, is_day_off, opens_at, closes_at, breaks
    ) values (
      p_organization_id, p_branch_id, p_staff_id,
      (day_entry->>'day_of_week')::smallint,
      (day_entry->>'is_day_off')::boolean,
      nullif(day_entry->>'opens_at', '')::time,
      nullif(day_entry->>'closes_at', '')::time,
      coalesce(day_entry->'breaks', '[]'::jsonb)
    )
    on conflict (organization_id, branch_id, staff_id, day_of_week) do update set
      is_day_off = excluded.is_day_off,
      opens_at = excluded.opens_at,
      closes_at = excluded.closes_at,
      breaks = excluded.breaks;
    updated_count := updated_count + 1;
  end loop;
  return updated_count;
end;
$$;
revoke all on function public.save_staff_weekly_schedule(uuid, uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.save_staff_weekly_schedule(uuid, uuid, uuid, jsonb) to authenticated;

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
    organization_id, branch_id, staff_id, exception_type, starts_at, ends_at, reason
  ) values (
    p_organization_id, p_branch_id, p_staff_id, p_exception_type, start_at, end_at, coalesce(p_reason, '')
  ) returning id into new_exception_id;
  return new_exception_id;
end;
$$;
revoke all on function public.create_staff_schedule_exception(uuid, uuid, uuid, text, date, date, boolean, time, time, text) from public, anon, authenticated;
grant execute on function public.create_staff_schedule_exception(uuid, uuid, uuid, text, date, date, boolean, time, time, text) to authenticated;

create or replace function private.deactivate_staff_eligibility()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status = 'active' and new.status = 'inactive' then
    update public.staff_service_eligibility e
    set status = 'inactive'
    where e.organization_id = new.organization_id and e.staff_id = new.id and e.status = 'active';
  end if;
  return new;
end;
$$;
revoke all on function private.deactivate_staff_eligibility() from public, anon, authenticated;
create trigger staff_profile_deactivate_eligibility after update of status on public.staff_profiles
  for each row execute function private.deactivate_staff_eligibility();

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
    details := jsonb_build_object('exception_type', new.exception_type, 'starts_at', new.starts_at, 'ends_at', new.ends_at, 'status', new.status);
  end if;
  insert into public.audit_logs (
    organization_id, branch_id, actor_auth_user_id, event_name, entity_type, entity_id, details
  ) values (new.organization_id, target_branch, actor_id, event, tg_table_name, target_staff, details);
  return new;
end;
$$;
revoke all on function private.audit_staff_change() from public, anon, authenticated;
create trigger staff_profiles_audit after insert or update on public.staff_profiles
  for each row execute function private.audit_staff_change();
create trigger staff_branch_assignments_audit after insert or update on public.staff_branch_assignments
  for each row execute function private.audit_staff_change();
create trigger staff_schedule_rules_audit after insert or update on public.staff_schedule_rules
  for each row execute function private.audit_staff_change();
create trigger staff_schedule_exceptions_audit after insert or update on public.staff_schedule_exceptions
  for each row execute function private.audit_staff_change();

insert into public.role_capabilities(role, capability) values
  ('organization_owner', 'staff.read'), ('organization_owner', 'staff.manage'),
  ('organization_owner', 'staff.assign'), ('organization_owner', 'staff.schedule.manage'),
  ('organization_owner', 'staff.leave.manage'), ('organization_owner', 'staff.self.read'),
  ('organization_admin', 'staff.read'), ('organization_admin', 'staff.manage'),
  ('organization_admin', 'staff.assign'), ('organization_admin', 'staff.schedule.manage'),
  ('organization_admin', 'staff.leave.manage'), ('organization_admin', 'staff.self.read'),
  ('branch_manager', 'staff.read'), ('branch_manager', 'staff.schedule.manage'),
  ('branch_manager', 'staff.leave.manage'), ('stylist_therapist', 'staff.self.read')
on conflict (role, capability) do nothing;

comment on table public.staff_schedule_rules is 'One weekly rule for each staff member, branch, and weekday; recurring breaks are stored as validated local-time intervals.';
comment on table public.staff_schedule_exceptions is 'Branch-local staff leave and unavailability intervals stored as timestamps resolved from the branch time zone.';
comment on column public.staff_profiles.user_profile_id is 'Optional link to an existing organization member; membership role remains the only authorization source.';
