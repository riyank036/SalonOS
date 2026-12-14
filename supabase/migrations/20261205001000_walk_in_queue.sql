-- Walk-ins share appointment lifecycle records, with an explicit queue for
-- arrivals whose service lines do not yet have a staff assignment.
begin;

alter table public.appointment_services alter column staff_id drop not null;

alter table public.appointment_status_events
  drop constraint appointment_status_events_event_type_check;
alter table public.appointment_status_events
  add constraint appointment_status_events_event_type_check check (event_type in (
    'created', 'rescheduled', 'checked_in', 'cancelled', 'no_show',
    'service_started', 'service_completed', 'completed', 'staff_assigned'
  ));

create table public.walk_in_queue_entries (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  branch_id uuid not null,
  appointment_id uuid not null,
  priority smallint not null default 0 check (priority between -100 and 100),
  status text not null check (status in ('waiting', 'assigned', 'in_service', 'completed', 'cancelled', 'no_show')),
  queued_at timestamptz not null default now(),
  idempotency_key uuid not null,
  request_payload jsonb not null check (jsonb_typeof(request_payload) = 'object'),
  created_by_membership_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, branch_id, appointment_id),
  unique (organization_id, branch_id, idempotency_key),
  foreign key (organization_id, branch_id, appointment_id)
    references public.appointments(organization_id, branch_id, id) on delete restrict,
  foreign key (organization_id, created_by_membership_id)
    references public.organization_memberships(organization_id, id) on delete restrict
);

create index walk_in_queue_branch_order_idx
  on public.walk_in_queue_entries(organization_id, branch_id, status, priority desc, queued_at, id);

alter table public.walk_in_queue_entries enable row level security;
revoke all on public.walk_in_queue_entries from anon, authenticated;
grant select on public.walk_in_queue_entries to authenticated;

create or replace function private.can_manage_walk_in_queue(target_org uuid, target_branch uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select private.has_org_role(target_org, array['organization_owner','organization_admin','branch_manager','receptionist'])
    and private.has_branch_access(target_org, target_branch);
$$;
revoke all on function private.can_manage_walk_in_queue(uuid, uuid) from public, anon;
grant execute on function private.can_manage_walk_in_queue(uuid, uuid) to authenticated;

create policy walk_in_queue_select_scope on public.walk_in_queue_entries for select to authenticated
  using ((select private.can_manage_walk_in_queue(organization_id, branch_id)));

create or replace function private.assert_walk_in_branch_open(p_organization_id uuid, p_branch_id uuid, p_at timestamptz)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  branch_zone text;
  local_at timestamp;
  branch_hours public.branch_business_hours%rowtype;
begin
  select b.time_zone into branch_zone from public.branches b
  where b.organization_id = p_organization_id and b.id = p_branch_id and b.status = 'active';
  if not found then raise exception using errcode = 'P0001', message = 'BOOKING_BRANCH_UNAVAILABLE'; end if;
  local_at := p_at at time zone branch_zone;
  select * into branch_hours from public.branch_business_hours h
  where h.organization_id = p_organization_id and h.branch_id = p_branch_id
    and h.day_of_week = extract(dow from local_at)::smallint;
  if not found or branch_hours.is_closed
    or local_at::time < branch_hours.opens_at or local_at::time >= branch_hours.closes_at then
    raise exception using errcode = 'P0001', message = 'WALKIN_BRANCH_CLOSED';
  end if;
end;
$$;
revoke all on function private.assert_walk_in_branch_open(uuid, uuid, timestamptz) from public, anon, authenticated;

create or replace function public.create_walk_in_appointment(
  p_organization_id uuid,
  p_branch_id uuid,
  p_customer_id uuid,
  p_services jsonb,
  p_idempotency_key uuid
)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  caller_id uuid := auth.uid();
  actor_membership uuid;
  existing_entry public.walk_in_queue_entries%rowtype;
  branch_zone text;
  local_start timestamp;
  booking_start timestamptz := transaction_timestamp();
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
  total_minutes integer := 0;
  has_assigned_staff boolean;
  has_unassigned_staff boolean;
  service_ids uuid[] := array[]::uuid[];
  request_payload jsonb;
begin
  if caller_id is null then raise exception using errcode = '28000', message = 'Authenticated actor required'; end if;
  if not private.can_manage_walk_in_queue(p_organization_id, p_branch_id) then
    raise exception using errcode = '42501', message = 'Walk-in access is not available';
  end if;
  if p_idempotency_key is null or p_customer_id is null or p_services is null
    or jsonb_typeof(p_services) <> 'array' or jsonb_array_length(p_services) not between 1 and 10 then
    raise exception using errcode = '22023', message = 'Walk-in needs a customer and one to ten services';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_services) item
    where jsonb_typeof(item) <> 'object'
      or nullif(item->>'serviceId','') is null
      or (item - 'serviceId' - 'staffId') <> '{}'::jsonb
      or (item ? 'staffId' and jsonb_typeof(item->'staffId') not in ('null','string'))
  ) then raise exception using errcode = '22023', message = 'Invalid walk-in service selection'; end if;
  select bool_or(nullif(item->>'staffId','') is not null), bool_or(nullif(item->>'staffId','') is null)
    into has_assigned_staff, has_unassigned_staff
  from jsonb_array_elements(p_services) item;
  if has_assigned_staff and has_unassigned_staff then
    raise exception using errcode = '22023', message = 'Assign every selected service or place every service in the waiting queue';
  end if;

  for service_item in select value from jsonb_array_elements(p_services)
  loop
    begin selected_service := (service_item.value->>'serviceId')::uuid;
    exception when invalid_text_representation then raise exception using errcode = '22023', message = 'Invalid service identifier'; end;
    if selected_service = any(service_ids) then raise exception using errcode = '22023', message = 'Duplicate walk-in service'; end if;
    service_ids := array_append(service_ids, selected_service);
  end loop;

  select m.id into actor_membership
  from public.organization_memberships m
  join public.user_profiles p on p.id = m.user_profile_id
  where m.organization_id = p_organization_id and p.auth_user_id = caller_id
    and p.status = 'active' and m.status = 'active';
  if actor_membership is null then raise exception using errcode = '42501', message = 'Walk-in access is not available'; end if;

  request_payload := jsonb_build_object('customer_id', p_customer_id, 'services', p_services);
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    p_organization_id::text || ':' || p_branch_id::text || ':' || p_idempotency_key::text, 0));
  select * into existing_entry from public.walk_in_queue_entries q
  where q.organization_id = p_organization_id and q.branch_id = p_branch_id
    and q.idempotency_key = p_idempotency_key for update;
  if found then
    if existing_entry.created_by_membership_id <> actor_membership or existing_entry.request_payload <> request_payload then
      raise exception using errcode = '22023', message = 'Walk-in request key was already used';
    end if;
    return existing_entry.appointment_id;
  end if;

  select b.time_zone into branch_zone from public.branches b
  where b.organization_id = p_organization_id and b.id = p_branch_id and b.status = 'active';
  if not found then raise exception using errcode = 'P0001', message = 'BOOKING_BRANCH_UNAVAILABLE'; end if;
  local_start := booking_start at time zone branch_zone;
  booking_start := local_start at time zone branch_zone;
  if not exists (
    select 1 from public.customers c join public.customer_branch_profiles cp
      on cp.organization_id = c.organization_id and cp.customer_id = c.id
    where c.organization_id = p_organization_id and c.id = p_customer_id
      and cp.branch_id = p_branch_id and c.status = 'active'
  ) then raise exception using errcode = 'P0001', message = 'BOOKING_CUSTOMER_UNAVAILABLE'; end if;

  for service_item in select value from jsonb_array_elements(p_services)
  loop
    selected_service := (service_item.value->>'serviceId')::uuid;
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
  if not has_assigned_staff then perform private.assert_walk_in_branch_open(p_organization_id, p_branch_id, booking_start); end if;

  insert into public.appointments (
    organization_id, branch_id, customer_id, source, status, scheduled_start_at, scheduled_end_at,
    business_date, created_by_membership_id, created_by, updated_by
  ) values (
    p_organization_id, p_branch_id, p_customer_id, 'walk_in', 'checked_in', booking_start,
    booking_end, local_start::date, actor_membership, caller_id, caller_id
  ) returning id into appointment_id;

  cursor_start := booking_start;
  for service_item in select value, ordinality from jsonb_array_elements(p_services) with ordinality
  loop
    selected_service := (service_item.value->>'serviceId')::uuid;
    selected_staff := nullif(service_item.value->>'staffId','')::uuid;
    select coalesce(bs.duration_override_minutes, s.default_duration_minutes), s.buffer_minutes,
      coalesce(bs.price_override_amount, s.default_price_amount), s.currency
    into duration_minutes, buffer_minutes, price_amount, service_currency
    from public.services s join public.branch_services bs
      on bs.organization_id = s.organization_id and bs.service_id = s.id and bs.branch_id = p_branch_id
    where s.organization_id = p_organization_id and s.id = selected_service
      and s.status = 'active' and bs.is_enabled;
    if selected_staff is not null then
      perform private.assert_staff_booking_slot(p_organization_id, p_branch_id, selected_service,
        selected_staff, cursor_start, cursor_start + make_interval(mins => duration_minutes + buffer_minutes));
    end if;
    insert into public.appointment_services (
      organization_id, branch_id, appointment_id, line_order, service_id, staff_id,
      scheduled_start_at, scheduled_end_at, duration_minutes_snapshot, buffer_minutes_snapshot,
      price_amount_snapshot, currency
    ) values (
      p_organization_id, p_branch_id, appointment_id, service_item.ordinality, selected_service, selected_staff,
      cursor_start, cursor_start + make_interval(mins => duration_minutes), duration_minutes,
      buffer_minutes, price_amount, service_currency
    ) returning id into line_id;
    if selected_staff is not null then
      insert into public.staff_booking_slots (
        organization_id, branch_id, appointment_id, appointment_service_id, staff_id, starts_at, ends_at
      ) values (
        p_organization_id, p_branch_id, appointment_id, line_id, selected_staff, cursor_start,
        cursor_start + make_interval(mins => duration_minutes + buffer_minutes)
      );
    end if;
    cursor_start := cursor_start + make_interval(mins => duration_minutes + buffer_minutes);
  end loop;

  insert into public.walk_in_queue_entries (
    organization_id, branch_id, appointment_id, status, idempotency_key, request_payload, created_by_membership_id
  ) values (
    p_organization_id, p_branch_id, appointment_id,
    case when has_assigned_staff then 'assigned' else 'waiting' end,
    p_idempotency_key, request_payload, actor_membership
  );
  insert into public.appointment_status_events (
    organization_id, branch_id, appointment_id, event_type, from_status, to_status, details, actor_auth_user_id
  ) values (
    p_organization_id, p_branch_id, appointment_id, 'created', null, 'checked_in',
    jsonb_build_object('source', 'walk_in', 'service_count', jsonb_array_length(p_services),
      'queue_status', case when has_assigned_staff then 'assigned' else 'waiting' end), caller_id
  );
  return appointment_id;
end;
$$;

create or replace function public.assign_walk_in_queue_staff(
  p_organization_id uuid,
  p_branch_id uuid,
  p_appointment_id uuid,
  p_services jsonb
)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  caller_id uuid := auth.uid();
  appointment_status text;
  queue_entry public.walk_in_queue_entries%rowtype;
  line record;
  input_item record;
  selected_staff uuid;
  cursor_start timestamptz := transaction_timestamp();
  local_start timestamp;
  branch_zone text;
  service_count integer;
  request_count integer;
  assignment_summary jsonb := '[]'::jsonb;
begin
  if caller_id is null then raise exception using errcode = '28000', message = 'Authenticated actor required'; end if;
  if not private.can_manage_walk_in_queue(p_organization_id, p_branch_id) then
    raise exception using errcode = '42501', message = 'Walk-in assignment access is not available';
  end if;
  if p_services is null or jsonb_typeof(p_services) <> 'array' or jsonb_array_length(p_services) not between 1 and 10
    or exists (select 1 from jsonb_array_elements(p_services) item
      where jsonb_typeof(item) <> 'object' or nullif(item->>'serviceId','') is null
        or nullif(item->>'staffId','') is null or (item - 'serviceId' - 'staffId') <> '{}'::jsonb) then
    raise exception using errcode = '22023', message = 'Choose an eligible team member for every queued service';
  end if;
  select count(distinct (item->>'serviceId')::uuid) into request_count from jsonb_array_elements(p_services) item;
  if request_count <> jsonb_array_length(p_services) then raise exception using errcode = '22023', message = 'Duplicate walk-in service assignment'; end if;

  select a.status into appointment_status from public.appointments a
  where a.organization_id = p_organization_id and a.branch_id = p_branch_id
    and a.id = p_appointment_id and a.source = 'walk_in' for update;
  if not found then raise exception using errcode = 'P0001', message = 'WALKIN_QUEUE_ENTRY_UNAVAILABLE'; end if;
  select * into queue_entry from public.walk_in_queue_entries q
  where q.organization_id = p_organization_id and q.branch_id = p_branch_id
    and q.appointment_id = p_appointment_id for update;
  if not found or appointment_status <> 'checked_in' then
    raise exception using errcode = 'P0001', message = 'WALKIN_QUEUE_ENTRY_UNAVAILABLE';
  end if;

  select count(*) into service_count from public.appointment_services aps
  where aps.organization_id = p_organization_id and aps.branch_id = p_branch_id
    and aps.appointment_id = p_appointment_id;
  if service_count <> request_count then raise exception using errcode = '22023', message = 'Walk-in service list has changed'; end if;
  if queue_entry.status = 'assigned' then
    if exists (
      select 1 from public.appointment_services aps
      left join jsonb_to_recordset(p_services) as requested("serviceId" uuid, "staffId" uuid)
        on requested."serviceId" = aps.service_id and requested."staffId" = aps.staff_id
      where aps.organization_id = p_organization_id and aps.branch_id = p_branch_id
        and aps.appointment_id = p_appointment_id and requested."serviceId" is null
    ) then raise exception using errcode = 'P0001', message = 'WALKIN_QUEUE_ENTRY_UNAVAILABLE'; end if;
    return;
  end if;
  if queue_entry.status <> 'waiting' or appointment_status <> 'checked_in' then
    raise exception using errcode = 'P0001', message = 'WALKIN_QUEUE_ENTRY_UNAVAILABLE';
  end if;

  select b.time_zone into branch_zone from public.branches b
  where b.organization_id = p_organization_id and b.id = p_branch_id and b.status = 'active';
  if not found then raise exception using errcode = 'P0001', message = 'BOOKING_BRANCH_UNAVAILABLE'; end if;
  local_start := cursor_start at time zone branch_zone;

  for line in select aps.* from public.appointment_services aps
    where aps.organization_id = p_organization_id and aps.branch_id = p_branch_id
      and aps.appointment_id = p_appointment_id order by aps.line_order for update
  loop
    selected_staff := null;
    for input_item in select value from jsonb_array_elements(p_services)
    loop
      if (input_item.value->>'serviceId')::uuid = line.service_id then
        begin selected_staff := (input_item.value->>'staffId')::uuid;
        exception when invalid_text_representation then raise exception using errcode = '22023', message = 'Invalid staff identifier'; end;
        exit;
      end if;
    end loop;
    if selected_staff is null then raise exception using errcode = '22023', message = 'Choose an eligible team member for every queued service'; end if;
    perform private.assert_staff_booking_slot(p_organization_id, p_branch_id, line.service_id,
      selected_staff, cursor_start,
      cursor_start + make_interval(mins => line.duration_minutes_snapshot + line.buffer_minutes_snapshot));
    update public.appointment_services set staff_id = selected_staff,
      scheduled_start_at = cursor_start,
      scheduled_end_at = cursor_start + make_interval(mins => line.duration_minutes_snapshot),
      updated_at = now()
    where organization_id = p_organization_id and branch_id = p_branch_id and id = line.id;
    insert into public.staff_booking_slots (
      organization_id, branch_id, appointment_id, appointment_service_id, staff_id, starts_at, ends_at
    ) values (
      p_organization_id, p_branch_id, p_appointment_id, line.id, selected_staff, cursor_start,
      cursor_start + make_interval(mins => line.duration_minutes_snapshot + line.buffer_minutes_snapshot)
    );
    assignment_summary := assignment_summary || jsonb_build_array(jsonb_build_object(
      'service_id', line.service_id, 'staff_id', selected_staff));
    cursor_start := cursor_start + make_interval(mins => line.duration_minutes_snapshot + line.buffer_minutes_snapshot);
  end loop;

  update public.appointments set scheduled_start_at = transaction_timestamp(),
    scheduled_end_at = cursor_start,
    business_date = local_start::date,
    updated_by = caller_id,
    updated_at = now()
  where organization_id = p_organization_id and branch_id = p_branch_id and id = p_appointment_id;
  update public.walk_in_queue_entries set status = 'assigned', updated_at = now()
  where organization_id = p_organization_id and branch_id = p_branch_id and appointment_id = p_appointment_id;
  insert into public.appointment_status_events (
    organization_id, branch_id, appointment_id, event_type, from_status, to_status, details, actor_auth_user_id
  ) values (
    p_organization_id, p_branch_id, p_appointment_id, 'staff_assigned', 'checked_in', 'checked_in',
    jsonb_build_object('service_assignments', assignment_summary), caller_id
  );
end;
$$;

create or replace function private.sync_walk_in_queue_status()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.source <> 'walk_in' or new.status = old.status then return new; end if;
  update public.walk_in_queue_entries set status = case new.status
      when 'in_service' then 'in_service'
      when 'completed' then 'completed'
      when 'cancelled' then 'cancelled'
      when 'no_show' then 'no_show'
      else status
    end,
    updated_at = now()
  where organization_id = new.organization_id and branch_id = new.branch_id and appointment_id = new.id
    and new.status in ('in_service','completed','cancelled','no_show');
  return new;
end;
$$;
revoke all on function private.sync_walk_in_queue_status() from public, anon, authenticated;
create trigger walk_in_queue_sync_status after update of status on public.appointments
  for each row execute function private.sync_walk_in_queue_status();

revoke all on function public.create_walk_in_appointment(uuid, uuid, uuid, jsonb, uuid) from public, anon, authenticated;
revoke all on function public.assign_walk_in_queue_staff(uuid, uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.create_walk_in_appointment(uuid, uuid, uuid, jsonb, uuid) to authenticated;
grant execute on function public.assign_walk_in_queue_staff(uuid, uuid, uuid, jsonb) to authenticated;

comment on table public.walk_in_queue_entries is 'Branch-scoped walk-in queue ordering and assignment state; appointment is the lifecycle record.';
comment on column public.appointment_services.staff_id is 'Nullable only for checked-in walk-ins waiting for staff assignment.';

commit;
