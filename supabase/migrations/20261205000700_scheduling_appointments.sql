-- Appointment booking and service delivery. All write commands are atomic
-- authenticated RPCs; the GiST exclusion constraint is the final overlap guard.
begin;

create extension if not exists btree_gist with schema extensions;

create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  branch_id uuid not null,
  customer_id uuid not null,
  source text not null default 'reception' check (source in ('reception', 'walk_in')),
  status text not null default 'booked'
    check (status in ('booked', 'checked_in', 'in_service', 'completed', 'cancelled', 'no_show')),
  scheduled_start_at timestamptz not null,
  scheduled_end_at timestamptz not null,
  business_date date not null,
  cancellation_reason text not null default '' check (length(cancellation_reason) <= 300),
  created_by_membership_id uuid not null,
  created_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
  updated_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  unique (organization_id, branch_id, id),
  foreign key (organization_id, branch_id, customer_id)
    references public.customer_branch_profiles(organization_id, branch_id, customer_id) on delete restrict,
  foreign key (organization_id, branch_id)
    references public.branches(organization_id, id) on delete restrict,
  foreign key (organization_id, created_by_membership_id)
    references public.organization_memberships(organization_id, id) on delete restrict,
  check (scheduled_start_at < scheduled_end_at),
  check ((status = 'cancelled') or cancellation_reason = '')
);
create index appointments_branch_day_idx
  on public.appointments(organization_id, branch_id, business_date, scheduled_start_at, status);
create index appointments_customer_history_idx
  on public.appointments(organization_id, customer_id, scheduled_start_at desc);

create table public.appointment_services (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  branch_id uuid not null,
  appointment_id uuid not null,
  line_order smallint not null check (line_order between 1 and 10),
  service_id uuid not null,
  staff_id uuid not null,
  scheduled_start_at timestamptz not null,
  scheduled_end_at timestamptz not null,
  duration_minutes_snapshot integer not null check (duration_minutes_snapshot between 1 and 1440),
  buffer_minutes_snapshot integer not null check (buffer_minutes_snapshot between 0 and 240),
  price_amount_snapshot numeric(19,4) not null check (price_amount_snapshot >= 0),
  currency char(3) not null check (currency = upper(currency)),
  status text not null default 'scheduled'
    check (status in ('scheduled', 'in_service', 'completed', 'cancelled', 'no_show')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, branch_id, appointment_id, id),
  unique (organization_id, branch_id, appointment_id, line_order),
  foreign key (organization_id, branch_id, appointment_id)
    references public.appointments(organization_id, branch_id, id) on delete restrict,
  foreign key (organization_id, service_id)
    references public.services(organization_id, id) on delete restrict,
  foreign key (organization_id, branch_id, staff_id)
    references public.staff_branch_assignments(organization_id, branch_id, staff_id) on delete restrict,
  check (scheduled_start_at < scheduled_end_at),
  check (scheduled_end_at - scheduled_start_at = make_interval(mins => duration_minutes_snapshot))
);
create index appointment_services_staff_idx
  on public.appointment_services(organization_id, branch_id, staff_id, scheduled_start_at, status);
create index appointment_services_service_idx
  on public.appointment_services(organization_id, service_id, appointment_id);

create table public.staff_booking_slots (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  branch_id uuid not null,
  appointment_id uuid not null,
  appointment_service_id uuid not null,
  staff_id uuid not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'active' check (status in ('active', 'released')),
  created_at timestamptz not null default now(),
  unique (organization_id, branch_id, appointment_service_id),
  foreign key (organization_id, branch_id, appointment_id)
    references public.appointments(organization_id, branch_id, id) on delete restrict,
  foreign key (organization_id, branch_id, appointment_id, appointment_service_id)
    references public.appointment_services(organization_id, branch_id, appointment_id, id) on delete restrict,
  foreign key (organization_id, branch_id, staff_id)
    references public.staff_branch_assignments(organization_id, branch_id, staff_id) on delete restrict,
  check (starts_at < ends_at),
  exclude using gist (
    organization_id with =,
    branch_id with =,
    staff_id with =,
    tstzrange(starts_at, ends_at, '[)') with &&
  ) where (status = 'active')
);
create index staff_booking_slots_appointment_idx on public.staff_booking_slots(organization_id, appointment_id);

create table public.appointment_status_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  branch_id uuid not null,
  appointment_id uuid not null,
  appointment_service_id uuid,
  event_type text not null check (event_type in (
    'created', 'rescheduled', 'checked_in', 'cancelled', 'no_show',
    'service_started', 'service_completed', 'completed'
  )),
  from_status text,
  to_status text not null check (to_status in ('booked', 'checked_in', 'in_service', 'completed', 'cancelled', 'no_show')),
  reason text not null default '' check (length(reason) <= 300),
  details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object'),
  actor_auth_user_id uuid not null references auth.users(id) on delete restrict,
  occurred_at timestamptz not null default now(),
  foreign key (organization_id, branch_id, appointment_id)
    references public.appointments(organization_id, branch_id, id) on delete restrict,
  foreign key (organization_id, branch_id, appointment_id, appointment_service_id)
    references public.appointment_services(organization_id, branch_id, appointment_id, id) on delete restrict
);
create index appointment_status_events_history_idx
  on public.appointment_status_events(organization_id, appointment_id, occurred_at desc);

create trigger appointments_set_updated_at before update on public.appointments
  for each row execute function private.set_updated_at();
create trigger appointment_services_set_updated_at before update on public.appointment_services
  for each row execute function private.set_updated_at();

alter table public.appointments enable row level security;
alter table public.appointment_services enable row level security;
alter table public.staff_booking_slots enable row level security;
alter table public.appointment_status_events enable row level security;
revoke all on public.appointments, public.appointment_services, public.staff_booking_slots, public.appointment_status_events
  from anon, authenticated;
grant select on public.appointments, public.appointment_services, public.appointment_status_events to authenticated;

create or replace function private.can_read_appointment(target_org uuid, target_branch uuid, target_appointment uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organization_memberships m
    join public.user_profiles p on p.id = m.user_profile_id
    where m.organization_id = target_org
      and p.auth_user_id = (select auth.uid())
      and p.status = 'active' and m.status = 'active'
      and (
        (m.role in ('organization_owner', 'organization_admin'))
        or (m.role in ('branch_manager', 'receptionist') and private.has_branch_access(target_org, target_branch))
        or (m.role = 'stylist_therapist' and private.has_branch_access(target_org, target_branch)
          and exists (
            select 1
            from public.appointment_services aps
            join public.staff_profiles sp
              on sp.organization_id = aps.organization_id and sp.id = aps.staff_id
            where aps.organization_id = target_org and aps.branch_id = target_branch
              and aps.appointment_id = target_appointment and sp.user_profile_id = p.id
          ))
      )
  );
$$;
revoke all on function private.can_read_appointment(uuid, uuid, uuid) from public, anon;
grant execute on function private.can_read_appointment(uuid, uuid, uuid) to authenticated;

create policy appointments_select_scope on public.appointments for select to authenticated
  using (private.can_read_appointment(organization_id, branch_id, id));
create policy appointment_services_select_scope on public.appointment_services for select to authenticated
  using (private.can_read_appointment(organization_id, branch_id, appointment_id));
create policy appointment_status_events_select_scope on public.appointment_status_events for select to authenticated
  using (private.can_read_appointment(organization_id, branch_id, appointment_id));
-- staff_booking_slots intentionally has no authenticated policy or table grants.

create or replace function private.assert_staff_booking_slot(
  p_organization_id uuid,
  p_branch_id uuid,
  p_service_id uuid,
  p_staff_id uuid,
  p_starts_at timestamptz,
  p_ends_at timestamptz
)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  branch_zone text;
  local_start timestamp;
  local_end timestamp;
  branch_hours public.branch_business_hours%rowtype;
  staff_rule public.staff_schedule_rules%rowtype;
  break_item record;
begin
  select b.time_zone into branch_zone from public.branches b
  where b.organization_id = p_organization_id and b.id = p_branch_id and b.status = 'active';
  if not found then
    raise exception using errcode = 'P0001', message = 'BOOKING_BRANCH_UNAVAILABLE';
  end if;

  local_start := p_starts_at at time zone branch_zone;
  local_end := p_ends_at at time zone branch_zone;
  if local_start::date <> local_end::date then
    raise exception using errcode = 'P0001', message = 'BOOKING_OUTSIDE_BRANCH_HOURS';
  end if;

  if not exists (
    select 1
    from public.services s
    join public.branch_services bs
      on bs.organization_id = s.organization_id and bs.service_id = s.id and bs.branch_id = p_branch_id
    join public.staff_service_eligibility e
      on e.organization_id = s.organization_id and e.branch_id = bs.branch_id and e.service_id = s.id
    join public.staff_branch_assignments a
      on a.organization_id = e.organization_id and a.branch_id = e.branch_id and a.staff_id = e.staff_id
    join public.staff_profiles sp on sp.organization_id = a.organization_id and sp.id = a.staff_id
    where s.organization_id = p_organization_id and s.id = p_service_id and s.status = 'active'
      and bs.is_enabled and e.staff_id = p_staff_id and e.status = 'active' and sp.status = 'active'
      and a.active_from <= local_start::date and (a.active_until is null or a.active_until >= local_start::date)
  ) then
    raise exception using errcode = 'P0001', message = 'BOOKING_STAFF_NOT_ELIGIBLE';
  end if;

  select * into branch_hours from public.branch_business_hours h
  where h.organization_id = p_organization_id and h.branch_id = p_branch_id
    and h.day_of_week = extract(dow from local_start)::smallint;
  if not found or branch_hours.is_closed or local_start::time < branch_hours.opens_at
    or local_end::time > branch_hours.closes_at then
    raise exception using errcode = 'P0001', message = 'BOOKING_OUTSIDE_BRANCH_HOURS';
  end if;

  select * into staff_rule from public.staff_schedule_rules r
  where r.organization_id = p_organization_id and r.branch_id = p_branch_id
    and r.staff_id = p_staff_id and r.day_of_week = extract(dow from local_start)::smallint;
  if not found or staff_rule.is_day_off or local_start::time < staff_rule.opens_at
    or local_end::time > staff_rule.closes_at then
    raise exception using errcode = 'P0001', message = 'BOOKING_STAFF_UNAVAILABLE';
  end if;

  for break_item in select value from jsonb_array_elements(staff_rule.breaks)
  loop
    if local_start::time < (break_item.value->>'ends_at')::time
      and local_end::time > (break_item.value->>'starts_at')::time then
      raise exception using errcode = 'P0001', message = 'BOOKING_STAFF_BREAK';
    end if;
  end loop;

  if exists (
    select 1 from public.staff_schedule_exceptions e
    where e.organization_id = p_organization_id and e.branch_id = p_branch_id
      and e.staff_id = p_staff_id and e.status = 'active'
      and tstzrange(e.starts_at, e.ends_at, '[)') && tstzrange(p_starts_at, p_ends_at, '[)')
  ) then
    raise exception using errcode = 'P0001', message = 'BOOKING_STAFF_EXCEPTION';
  end if;
end;
$$;
revoke all on function private.assert_staff_booking_slot(uuid, uuid, uuid, uuid, timestamptz, timestamptz)
  from public, anon, authenticated;

create or replace function public.create_appointment(
  p_organization_id uuid,
  p_branch_id uuid,
  p_customer_id uuid,
  p_business_date date,
  p_start_time time,
  p_services jsonb
)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  caller_id uuid := auth.uid();
  actor_membership uuid;
  branch_zone text;
  local_start timestamp;
  booking_start timestamptz;
  booking_end timestamptz;
  cursor_start timestamptz;
  service_item record;
  selected_service uuid;
  selected_staff uuid;
  duration_minutes integer;
  buffer_minutes integer;
  price_amount numeric(19,4);
  service_currency char(3);
  line_id uuid;
  appointment_id uuid;
  line_number integer := 0;
  total_minutes integer := 0;
  actor_profile uuid;
begin
  if caller_id is null then raise exception using errcode = '28000', message = 'Authenticated actor required'; end if;
  if not private.has_org_role(p_organization_id, array['organization_owner','organization_admin','branch_manager','receptionist'])
    or not private.has_branch_access(p_organization_id, p_branch_id) then
    raise exception using errcode = '42501', message = 'Appointment access is not available';
  end if;
  if p_services is null or jsonb_typeof(p_services) <> 'array' then
    raise exception using errcode = '22023', message = 'Appointment services must be a JSON array';
  end if;
  if jsonb_array_length(p_services) not between 1 and 10 then
    raise exception using errcode = '22023', message = 'Appointment needs one to ten services';
  end if;
  if (select count(distinct value->>'serviceId') from jsonb_array_elements(p_services)) <> jsonb_array_length(p_services)
    or exists (select 1 from jsonb_array_elements(p_services) item
      where jsonb_typeof(item) <> 'object' or nullif(item->>'serviceId','') is null or nullif(item->>'staffId','') is null) then
    raise exception using errcode = '22023', message = 'Each appointment service needs one staff assignment';
  end if;

  select m.id, m.user_profile_id into actor_membership, actor_profile
  from public.organization_memberships m join public.user_profiles p on p.id = m.user_profile_id
  where m.organization_id = p_organization_id and p.auth_user_id = caller_id
    and p.status = 'active' and m.status = 'active';
  select b.time_zone into branch_zone from public.branches b
  where b.organization_id = p_organization_id and b.id = p_branch_id and b.status = 'active';
  if not found or actor_membership is null then
    raise exception using errcode = '42501', message = 'Appointment branch is not available';
  end if;
  if not exists (
    select 1 from public.customers c join public.customer_branch_profiles cp
      on cp.organization_id = c.organization_id and cp.customer_id = c.id
    where c.organization_id = p_organization_id and c.id = p_customer_id
      and cp.branch_id = p_branch_id and c.status = 'active'
  ) then raise exception using errcode = 'P0001', message = 'BOOKING_CUSTOMER_UNAVAILABLE'; end if;

  local_start := p_business_date + p_start_time;
  booking_start := local_start at time zone branch_zone;
  if (booking_start at time zone branch_zone) <> local_start or booking_start < now() then
    raise exception using errcode = 'P0001', message = 'BOOKING_START_INVALID';
  end if;

  for service_item in select value, ordinality from jsonb_array_elements(p_services) with ordinality
  loop
    begin
      selected_service := (service_item.value->>'serviceId')::uuid;
      selected_staff := (service_item.value->>'staffId')::uuid;
    exception when invalid_text_representation then
      raise exception using errcode = '22023', message = 'Invalid appointment service or staff identifier';
    end;
    select coalesce(bs.duration_override_minutes, s.default_duration_minutes), s.buffer_minutes,
      coalesce(bs.price_override_amount, s.default_price_amount), s.currency
    into duration_minutes, buffer_minutes, price_amount, service_currency
    from public.services s join public.branch_services bs
      on bs.organization_id = s.organization_id and bs.service_id = s.id and bs.branch_id = p_branch_id
    where s.organization_id = p_organization_id and s.id = selected_service
      and s.status = 'active' and bs.is_enabled;
    if not found then raise exception using errcode = 'P0001', message = 'BOOKING_SERVICE_UNAVAILABLE'; end if;
    total_minutes := total_minutes + duration_minutes + buffer_minutes;
  end loop;
  booking_end := booking_start + make_interval(mins => total_minutes);

  insert into public.appointments (
    organization_id, branch_id, customer_id, source, status, scheduled_start_at, scheduled_end_at,
    business_date, created_by_membership_id, created_by, updated_by
  ) values (
    p_organization_id, p_branch_id, p_customer_id, 'reception', 'booked', booking_start,
    booking_end, p_business_date, actor_membership, caller_id, caller_id
  ) returning id into appointment_id;

  cursor_start := booking_start;
  for service_item in select value, ordinality from jsonb_array_elements(p_services) with ordinality
  loop
    selected_service := (service_item.value->>'serviceId')::uuid;
    selected_staff := (service_item.value->>'staffId')::uuid;
    select coalesce(bs.duration_override_minutes, s.default_duration_minutes), s.buffer_minutes,
      coalesce(bs.price_override_amount, s.default_price_amount), s.currency
    into duration_minutes, buffer_minutes, price_amount, service_currency
    from public.services s join public.branch_services bs
      on bs.organization_id = s.organization_id and bs.service_id = s.id and bs.branch_id = p_branch_id
    where s.organization_id = p_organization_id and s.id = selected_service
      and s.status = 'active' and bs.is_enabled;
    perform private.assert_staff_booking_slot(p_organization_id, p_branch_id, selected_service,
      selected_staff, cursor_start, cursor_start + make_interval(mins => duration_minutes + buffer_minutes));
    insert into public.appointment_services (
      organization_id, branch_id, appointment_id, line_order, service_id, staff_id,
      scheduled_start_at, scheduled_end_at, duration_minutes_snapshot, buffer_minutes_snapshot,
      price_amount_snapshot, currency
    ) values (
      p_organization_id, p_branch_id, appointment_id, service_item.ordinality, selected_service, selected_staff,
      cursor_start, cursor_start + make_interval(mins => duration_minutes), duration_minutes,
      buffer_minutes, price_amount, service_currency
    ) returning id into line_id;
    insert into public.staff_booking_slots (
      organization_id, branch_id, appointment_id, appointment_service_id, staff_id, starts_at, ends_at
    ) values (
      p_organization_id, p_branch_id, appointment_id, line_id, selected_staff, cursor_start,
      cursor_start + make_interval(mins => duration_minutes + buffer_minutes)
    );
    cursor_start := cursor_start + make_interval(mins => duration_minutes + buffer_minutes);
  end loop;

  insert into public.appointment_status_events (
    organization_id, branch_id, appointment_id, event_type, from_status, to_status,
    details, actor_auth_user_id
  ) values (
    p_organization_id, p_branch_id, appointment_id, 'created', null, 'booked',
    jsonb_build_object('scheduled_start_at', booking_start, 'scheduled_end_at', booking_end,
      'service_count', jsonb_array_length(p_services)), caller_id
  );
  return appointment_id;
end;
$$;

create or replace function public.reschedule_appointment(
  p_organization_id uuid,
  p_branch_id uuid,
  p_appointment_id uuid,
  p_business_date date,
  p_start_time time,
  p_reason text default ''
)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  caller_id uuid := auth.uid();
  branch_zone text;
  local_start timestamp;
  new_start timestamptz;
  new_end timestamptz;
  old_start timestamptz;
  old_end timestamptz;
  old_status text;
  current_line record;
  cursor_start timestamptz;
begin
  if caller_id is null then raise exception using errcode = '28000', message = 'Authenticated actor required'; end if;
  if not private.has_org_role(p_organization_id, array['organization_owner','organization_admin','branch_manager','receptionist'])
    or not private.has_branch_access(p_organization_id, p_branch_id) then
    raise exception using errcode = '42501', message = 'Appointment access is not available';
  end if;
  if length(btrim(coalesce(p_reason,''))) > 300 then raise exception using errcode = '22023', message = 'Reason is too long'; end if;
  select b.time_zone into branch_zone from public.branches b
  where b.organization_id = p_organization_id and b.id = p_branch_id and b.status = 'active';
  if not found then raise exception using errcode = '42501', message = 'Appointment branch is not available'; end if;
  select a.scheduled_start_at, a.scheduled_end_at, a.status into old_start, old_end, old_status
  from public.appointments a where a.organization_id = p_organization_id
    and a.branch_id = p_branch_id and a.id = p_appointment_id for update;
  if not found then raise exception using errcode = 'P0001', message = 'APPOINTMENT_NOT_AVAILABLE'; end if;
  if old_status <> 'booked' then raise exception using errcode = 'P0001', message = 'APPOINTMENT_STATUS_INVALID'; end if;
  local_start := p_business_date + p_start_time;
  new_start := local_start at time zone branch_zone;
  if (new_start at time zone branch_zone) <> local_start or new_start < now() then
    raise exception using errcode = 'P0001', message = 'BOOKING_START_INVALID';
  end if;

  cursor_start := new_start;
  for current_line in select aps.* from public.appointment_services aps
    where aps.organization_id = p_organization_id and aps.branch_id = p_branch_id
      and aps.appointment_id = p_appointment_id order by aps.line_order for update
  loop
    perform private.assert_staff_booking_slot(p_organization_id, p_branch_id, current_line.service_id,
      current_line.staff_id, cursor_start,
      cursor_start + make_interval(mins => current_line.duration_minutes_snapshot + current_line.buffer_minutes_snapshot));
    update public.appointment_services set scheduled_start_at = cursor_start,
      scheduled_end_at = cursor_start + make_interval(mins => current_line.duration_minutes_snapshot)
    where id = current_line.id;
    update public.staff_booking_slots set starts_at = cursor_start,
      ends_at = cursor_start + make_interval(mins => current_line.duration_minutes_snapshot + current_line.buffer_minutes_snapshot)
    where organization_id = p_organization_id and appointment_service_id = current_line.id and status = 'active';
    cursor_start := cursor_start + make_interval(mins => current_line.duration_minutes_snapshot + current_line.buffer_minutes_snapshot);
  end loop;
  new_end := cursor_start;
  update public.appointments set scheduled_start_at = new_start, scheduled_end_at = new_end,
    business_date = p_business_date, updated_by = caller_id
  where organization_id = p_organization_id and branch_id = p_branch_id and id = p_appointment_id;
  insert into public.appointment_status_events (
    organization_id, branch_id, appointment_id, event_type, from_status, to_status, reason, details, actor_auth_user_id
  ) values (
    p_organization_id, p_branch_id, p_appointment_id, 'rescheduled', old_status, old_status, btrim(coalesce(p_reason,'')),
    jsonb_build_object('old_start_at', old_start, 'old_end_at', old_end, 'new_start_at', new_start, 'new_end_at', new_end), caller_id
  );
end;
$$;

create or replace function public.check_in_appointment(p_organization_id uuid, p_branch_id uuid, p_appointment_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare caller_id uuid := auth.uid(); previous_status text;
begin
  if caller_id is null then raise exception using errcode = '28000', message = 'Authenticated actor required'; end if;
  if not private.has_org_role(p_organization_id, array['organization_owner','organization_admin','branch_manager','receptionist'])
    or not private.has_branch_access(p_organization_id, p_branch_id) then
    raise exception using errcode = '42501', message = 'Appointment access is not available'; end if;
  update public.appointments set status = 'checked_in', updated_by = caller_id
  where organization_id = p_organization_id and branch_id = p_branch_id and id = p_appointment_id
    and status = 'booked' returning 'booked' into previous_status;
  if not found then raise exception using errcode = 'P0001', message = 'APPOINTMENT_STATUS_INVALID'; end if;
  insert into public.appointment_status_events (
    organization_id, branch_id, appointment_id, event_type, from_status, to_status, actor_auth_user_id
  ) values (p_organization_id, p_branch_id, p_appointment_id, 'checked_in', previous_status, 'checked_in', caller_id);
end;
$$;

create or replace function public.cancel_appointment(
  p_organization_id uuid, p_branch_id uuid, p_appointment_id uuid, p_reason text
)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare caller_id uuid := auth.uid(); previous_status text;
begin
  if caller_id is null then raise exception using errcode = '28000', message = 'Authenticated actor required'; end if;
  if not private.has_org_role(p_organization_id, array['organization_owner','organization_admin','branch_manager','receptionist'])
    or not private.has_branch_access(p_organization_id, p_branch_id) then
    raise exception using errcode = '42501', message = 'Appointment access is not available'; end if;
  if length(btrim(coalesce(p_reason,''))) not between 3 and 300 then
    raise exception using errcode = '22023', message = 'A cancellation reason is required'; end if;
  update public.appointments set status = 'cancelled', cancellation_reason = btrim(p_reason), updated_by = caller_id
  where organization_id = p_organization_id and branch_id = p_branch_id and id = p_appointment_id
    and status in ('booked','checked_in') returning status into previous_status;
  if not found then raise exception using errcode = 'P0001', message = 'APPOINTMENT_STATUS_INVALID'; end if;
  update public.appointment_services set status = 'cancelled'
  where organization_id = p_organization_id and appointment_id = p_appointment_id and status = 'scheduled';
  update public.staff_booking_slots set status = 'released'
  where organization_id = p_organization_id and branch_id = p_branch_id and appointment_id = p_appointment_id and status = 'active';
  insert into public.appointment_status_events (
    organization_id, branch_id, appointment_id, event_type, from_status, to_status, reason, actor_auth_user_id
  ) values (p_organization_id, p_branch_id, p_appointment_id, 'cancelled', previous_status, 'cancelled', btrim(p_reason), caller_id);
end;
$$;

create or replace function public.mark_appointment_no_show(p_organization_id uuid, p_branch_id uuid, p_appointment_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare caller_id uuid := auth.uid(); previous_status text;
begin
  if caller_id is null then raise exception using errcode = '28000', message = 'Authenticated actor required'; end if;
  if not private.has_org_role(p_organization_id, array['organization_owner','organization_admin','branch_manager','receptionist'])
    or not private.has_branch_access(p_organization_id, p_branch_id) then
    raise exception using errcode = '42501', message = 'Appointment access is not available'; end if;
  update public.appointments set status = 'no_show', updated_by = caller_id
  where organization_id = p_organization_id and branch_id = p_branch_id and id = p_appointment_id
    and status = 'booked' and scheduled_start_at <= now() returning 'booked' into previous_status;
  if not found then raise exception using errcode = 'P0001', message = 'APPOINTMENT_STATUS_INVALID'; end if;
  update public.appointment_services set status = 'no_show'
  where organization_id = p_organization_id and appointment_id = p_appointment_id and status = 'scheduled';
  update public.staff_booking_slots set status = 'released'
  where organization_id = p_organization_id and branch_id = p_branch_id and appointment_id = p_appointment_id and status = 'active';
  insert into public.appointment_status_events (
    organization_id, branch_id, appointment_id, event_type, from_status, to_status, actor_auth_user_id
  ) values (p_organization_id, p_branch_id, p_appointment_id, 'no_show', previous_status, 'no_show', caller_id);
end;
$$;

create or replace function public.start_appointment_service(
  p_organization_id uuid, p_branch_id uuid, p_appointment_id uuid, p_appointment_service_id uuid
)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  caller_id uuid := auth.uid();
  actor_profile uuid;
  actor_role text;
  parent_status text;
  target_line public.appointment_services%rowtype;
begin
  if caller_id is null then raise exception using errcode = '28000', message = 'Authenticated actor required'; end if;
  select p.id, m.role into actor_profile, actor_role
  from public.organization_memberships m join public.user_profiles p on p.id = m.user_profile_id
  where m.organization_id = p_organization_id and p.auth_user_id = caller_id
    and p.status = 'active' and m.status = 'active';
  if actor_role not in ('organization_owner','organization_admin','branch_manager','stylist_therapist')
    or not private.has_branch_access(p_organization_id, p_branch_id) then
    raise exception using errcode = '42501', message = 'Service progress access is not available'; end if;
  select a.status into parent_status from public.appointments a where a.organization_id = p_organization_id
    and a.branch_id = p_branch_id and a.id = p_appointment_id for update;
  if not found or parent_status not in ('checked_in','in_service') then
    raise exception using errcode = 'P0001', message = 'APPOINTMENT_STATUS_INVALID'; end if;
  select * into target_line from public.appointment_services aps where aps.organization_id = p_organization_id
    and aps.branch_id = p_branch_id and aps.appointment_id = p_appointment_id and aps.id = p_appointment_service_id for update;
  if not found or target_line.status <> 'scheduled' then
    raise exception using errcode = 'P0001', message = 'APPOINTMENT_SERVICE_STATUS_INVALID'; end if;
  if actor_role = 'stylist_therapist' and not exists (
    select 1 from public.staff_profiles sp where sp.organization_id = p_organization_id
      and sp.id = target_line.staff_id and sp.user_profile_id = actor_profile and sp.status = 'active'
  ) then raise exception using errcode = '42501', message = 'Assigned stylist access is required'; end if;
  if exists (
    select 1 from public.appointment_services earlier where earlier.organization_id = p_organization_id
      and earlier.appointment_id = p_appointment_id and earlier.line_order < target_line.line_order
      and earlier.status <> 'completed'
  ) then raise exception using errcode = 'P0001', message = 'APPOINTMENT_SERVICE_ORDER_INVALID'; end if;
  update public.appointment_services set status = 'in_service' where id = target_line.id;
  if parent_status = 'checked_in' then
    update public.appointments set status = 'in_service', updated_by = caller_id where id = p_appointment_id;
  end if;
  insert into public.appointment_status_events (
    organization_id, branch_id, appointment_id, appointment_service_id, event_type,
    from_status, to_status, actor_auth_user_id
  ) values (p_organization_id, p_branch_id, p_appointment_id, target_line.id, 'service_started',
    parent_status, case when parent_status = 'checked_in' then 'in_service' else parent_status end, caller_id);
end;
$$;

create or replace function public.complete_appointment_service(
  p_organization_id uuid, p_branch_id uuid, p_appointment_id uuid, p_appointment_service_id uuid
)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  caller_id uuid := auth.uid();
  actor_profile uuid;
  actor_role text;
  target_line public.appointment_services%rowtype;
  all_complete boolean;
begin
  if caller_id is null then raise exception using errcode = '28000', message = 'Authenticated actor required'; end if;
  select p.id, m.role into actor_profile, actor_role
  from public.organization_memberships m join public.user_profiles p on p.id = m.user_profile_id
  where m.organization_id = p_organization_id and p.auth_user_id = caller_id
    and p.status = 'active' and m.status = 'active';
  if actor_role not in ('organization_owner','organization_admin','branch_manager','stylist_therapist')
    or not private.has_branch_access(p_organization_id, p_branch_id) then
    raise exception using errcode = '42501', message = 'Service progress access is not available'; end if;
  perform 1 from public.appointments a where a.organization_id = p_organization_id
    and a.branch_id = p_branch_id and a.id = p_appointment_id and a.status = 'in_service' for update;
  if not found then raise exception using errcode = 'P0001', message = 'APPOINTMENT_STATUS_INVALID'; end if;
  select * into target_line from public.appointment_services aps where aps.organization_id = p_organization_id
    and aps.branch_id = p_branch_id and aps.appointment_id = p_appointment_id and aps.id = p_appointment_service_id for update;
  if not found or target_line.status <> 'in_service' then
    raise exception using errcode = 'P0001', message = 'APPOINTMENT_SERVICE_STATUS_INVALID'; end if;
  if actor_role = 'stylist_therapist' and not exists (
    select 1 from public.staff_profiles sp where sp.organization_id = p_organization_id
      and sp.id = target_line.staff_id and sp.user_profile_id = actor_profile and sp.status = 'active'
  ) then raise exception using errcode = '42501', message = 'Assigned stylist access is required'; end if;
  update public.appointment_services set status = 'completed' where id = target_line.id;
  select not exists (
    select 1 from public.appointment_services aps where aps.organization_id = p_organization_id
      and aps.appointment_id = p_appointment_id and aps.id <> target_line.id and aps.status <> 'completed'
  ) into all_complete;
  if all_complete then
    update public.appointments set status = 'completed', updated_by = caller_id where id = p_appointment_id;
  end if;
  insert into public.appointment_status_events (
    organization_id, branch_id, appointment_id, appointment_service_id, event_type,
    from_status, to_status, actor_auth_user_id
  ) values (p_organization_id, p_branch_id, p_appointment_id, target_line.id,
    case when all_complete then 'completed' else 'service_completed' end,
    'in_service', case when all_complete then 'completed' else 'in_service' end, caller_id);
end;
$$;

create or replace function private.audit_appointment_change()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
  target_id uuid := new.id;
  event_name text;
  safe_details jsonb;
begin
  if actor_id is null then raise exception using errcode = '28000', message = 'Authenticated actor required'; end if;
  if tg_op = 'INSERT' then
    event_name := 'appointment.created';
    safe_details := jsonb_build_object('status', new.status, 'business_date', new.business_date,
      'scheduled_start_at', new.scheduled_start_at, 'scheduled_end_at', new.scheduled_end_at, 'source', new.source);
  else
    event_name := 'appointment.' || new.status;
    safe_details := jsonb_build_object('previous_status', old.status, 'status', new.status,
      'business_date', new.business_date, 'scheduled_start_at', new.scheduled_start_at,
      'scheduled_end_at', new.scheduled_end_at, 'cancellation_reason', nullif(new.cancellation_reason,''));
  end if;
  insert into public.audit_logs (organization_id, branch_id, actor_auth_user_id, event_name, entity_type, entity_id, details)
  values (new.organization_id, new.branch_id, actor_id, event_name, 'appointments', target_id, safe_details);
  return new;
end;
$$;
revoke all on function private.audit_appointment_change() from public, anon, authenticated;
create trigger appointments_audit_change after insert or update on public.appointments
  for each row execute function private.audit_appointment_change();

revoke all on function public.create_appointment(uuid, uuid, uuid, date, time, jsonb) from public, anon, authenticated;
revoke all on function public.reschedule_appointment(uuid, uuid, uuid, date, time, text) from public, anon, authenticated;
revoke all on function public.check_in_appointment(uuid, uuid, uuid) from public, anon, authenticated;
revoke all on function public.cancel_appointment(uuid, uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.mark_appointment_no_show(uuid, uuid, uuid) from public, anon, authenticated;
revoke all on function public.start_appointment_service(uuid, uuid, uuid, uuid) from public, anon, authenticated;
revoke all on function public.complete_appointment_service(uuid, uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.create_appointment(uuid, uuid, uuid, date, time, jsonb) to authenticated;
grant execute on function public.reschedule_appointment(uuid, uuid, uuid, date, time, text) to authenticated;
grant execute on function public.check_in_appointment(uuid, uuid, uuid) to authenticated;
grant execute on function public.cancel_appointment(uuid, uuid, uuid, text) to authenticated;
grant execute on function public.mark_appointment_no_show(uuid, uuid, uuid) to authenticated;
grant execute on function public.start_appointment_service(uuid, uuid, uuid, uuid) to authenticated;
grant execute on function public.complete_appointment_service(uuid, uuid, uuid, uuid) to authenticated;

insert into public.role_capabilities(role, capability) values
  ('organization_owner','appointment.read'), ('organization_owner','appointment.manage'), ('organization_owner','appointment.service.manage'),
  ('organization_admin','appointment.read'), ('organization_admin','appointment.manage'), ('organization_admin','appointment.service.manage'),
  ('branch_manager','appointment.read'), ('branch_manager','appointment.manage'), ('branch_manager','appointment.service.manage'),
  ('receptionist','appointment.read'), ('receptionist','appointment.manage'),
  ('stylist_therapist','appointment.read'), ('stylist_therapist','appointment.service.manage')
on conflict (role, capability) do nothing;

comment on table public.appointments is 'Branch-scoped appointment parent; scheduled end includes each sequential service buffer.';
comment on table public.appointment_services is 'Ordered service lines with branch-price, duration, buffer, and staff snapshots.';
comment on table public.staff_booking_slots is 'Exclusive staff reservation intervals; PostgreSQL exclusion constraint is the final overlap guard.';
comment on table public.appointment_status_events is 'Append-only appointment and service lifecycle events.';

commit;
