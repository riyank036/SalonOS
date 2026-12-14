-- SalonOS AI identity, tenant access, and resumable first-branch setup.
-- No service-role credential is needed for application requests.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  legal_name text,
  display_name text not null check (length(btrim(display_name)) between 2 and 120),
  status text not null default 'onboarding' check (status in ('onboarding', 'active', 'suspended')),
  default_currency char(3) not null default 'INR' check (default_currency = upper(default_currency)),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, created_by)
);

create table public.branches (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  name text not null check (length(btrim(name)) between 2 and 120),
  code text not null check (code ~ '^[A-Z0-9][A-Z0-9_-]{1,19}$'),
  time_zone text not null,
  address_line_1 text,
  address_line_2 text,
  city text,
  state text,
  postal_code text,
  phone text,
  status text not null default 'onboarding' check (status in ('onboarding', 'active', 'suspended', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  unique (organization_id, code)
);

create table public.user_profiles (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid not null unique references auth.users(id) on delete restrict,
  display_name text not null check (length(btrim(display_name)) between 1 and 120),
  status text not null default 'active' check (status in ('active', 'suspended', 'deleted')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.organization_memberships (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  user_profile_id uuid not null references public.user_profiles(id) on delete restrict,
  role text not null check (role in ('organization_owner', 'organization_admin', 'branch_manager', 'receptionist', 'stylist_therapist', 'inventory_manager', 'customer')),
  status text not null default 'active' check (status in ('invited', 'active', 'suspended', 'removed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, user_profile_id),
  unique (organization_id, id)
);

create table public.membership_branches (
  organization_id uuid not null,
  membership_id uuid not null,
  branch_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (membership_id, branch_id),
  foreign key (organization_id, membership_id) references public.organization_memberships(organization_id, id) on delete restrict,
  foreign key (organization_id, branch_id) references public.branches(organization_id, id) on delete restrict
);

create table public.role_capabilities (
  role text not null check (role in ('organization_owner', 'organization_admin', 'branch_manager', 'receptionist', 'stylist_therapist', 'inventory_manager', 'customer')),
  capability text not null,
  primary key (role, capability)
);

create table public.organization_onboarding (
  organization_id uuid primary key references public.organizations(id) on delete restrict,
  created_by uuid not null references auth.users(id) on delete restrict,
  branch_id uuid,
  current_step smallint not null default 2 check (current_step between 2 and 6),
  status text not null default 'in_progress' check (status in ('in_progress', 'completed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (organization_id, created_by) references public.organizations(id, created_by) on delete restrict,
  foreign key (organization_id, branch_id) references public.branches(organization_id, id) on delete restrict
);

create unique index organization_onboarding_one_open_per_owner
  on public.organization_onboarding(created_by) where status = 'in_progress';

create table public.branch_business_hours (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  branch_id uuid not null,
  day_of_week smallint not null check (day_of_week between 0 and 6),
  opens_at time,
  closes_at time,
  is_closed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (organization_id, branch_id) references public.branches(organization_id, id) on delete restrict,
  unique (organization_id, branch_id, day_of_week),
  check (
    (is_closed and opens_at is null and closes_at is null)
    or (not is_closed and opens_at is not null and closes_at is not null and opens_at < closes_at)
  )
);

create table public.service_categories (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  name text not null check (length(btrim(name)) between 2 and 80),
  status text not null default 'active' check (status in ('active', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id)
);
create unique index service_categories_org_name_unique on public.service_categories(organization_id, lower(name));

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  branch_id uuid,
  actor_auth_user_id uuid not null references auth.users(id) on delete restrict,
  event_name text not null,
  entity_type text not null,
  entity_id uuid not null,
  correlation_id uuid not null default gen_random_uuid(),
  details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object'),
  created_at timestamptz not null default now(),
  foreign key (organization_id, branch_id) references public.branches(organization_id, id) on delete restrict
);

create index branches_org_status_idx on public.branches(organization_id, status);
create index memberships_user_status_idx on public.organization_memberships(user_profile_id, status, organization_id);
create index membership_branches_scope_idx on public.membership_branches(organization_id, branch_id, membership_id);
create index onboarding_creator_status_idx on public.organization_onboarding(created_by, status);
create index branch_business_hours_lookup_idx on public.branch_business_hours(organization_id, branch_id, day_of_week);
create index audit_logs_org_time_idx on public.audit_logs(organization_id, created_at desc);

create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger organizations_set_updated_at before update on public.organizations for each row execute function private.set_updated_at();
create trigger branches_set_updated_at before update on public.branches for each row execute function private.set_updated_at();
create trigger user_profiles_set_updated_at before update on public.user_profiles for each row execute function private.set_updated_at();
create trigger organization_memberships_set_updated_at before update on public.organization_memberships for each row execute function private.set_updated_at();
create trigger organization_onboarding_set_updated_at before update on public.organization_onboarding for each row execute function private.set_updated_at();
create trigger branch_business_hours_set_updated_at before update on public.branch_business_hours for each row execute function private.set_updated_at();
create trigger service_categories_set_updated_at before update on public.service_categories for each row execute function private.set_updated_at();

create or replace function private.has_org_role(target_org uuid, accepted_roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organization_memberships m
    join public.user_profiles p on p.id = m.user_profile_id
    where m.organization_id = target_org
      and p.auth_user_id = (select auth.uid())
      and p.status = 'active'
      and m.status = 'active'
      and m.role = any(accepted_roles)
  );
$$;

create or replace function private.has_org_access(target_org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organization_memberships m
    join public.user_profiles p on p.id = m.user_profile_id
    where m.organization_id = target_org
      and p.auth_user_id = (select auth.uid())
      and p.status = 'active'
      and m.status = 'active'
  );
$$;

create or replace function private.has_branch_access(target_org uuid, target_branch uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organization_memberships m
    join public.user_profiles p on p.id = m.user_profile_id
    where m.organization_id = target_org
      and p.auth_user_id = (select auth.uid())
      and p.status = 'active'
      and m.status = 'active'
      and (
        m.role in ('organization_owner', 'organization_admin')
        or exists (
          select 1 from public.membership_branches mb
          where mb.organization_id = target_org
            and mb.membership_id = m.id
            and mb.branch_id = target_branch
        )
      )
  );
$$;

create or replace function private.current_user_profile_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.id from public.user_profiles p
  where p.auth_user_id = (select auth.uid()) and p.status = 'active'
  limit 1;
$$;

revoke all on function private.set_updated_at() from public, anon, authenticated;
revoke all on function private.has_org_role(uuid, text[]) from public, anon, authenticated;
revoke all on function private.has_org_access(uuid) from public, anon, authenticated;
revoke all on function private.has_branch_access(uuid, uuid) from public, anon, authenticated;
revoke all on function private.current_user_profile_id() from public, anon, authenticated;
grant execute on function private.has_org_role(uuid, text[]) to authenticated;
grant execute on function private.has_org_access(uuid) to authenticated;
grant execute on function private.has_branch_access(uuid, uuid) to authenticated;
grant execute on function private.current_user_profile_id() to authenticated;

alter table public.organizations enable row level security;
alter table public.branches enable row level security;
alter table public.user_profiles enable row level security;
alter table public.organization_memberships enable row level security;
alter table public.membership_branches enable row level security;
alter table public.role_capabilities enable row level security;
alter table public.organization_onboarding enable row level security;
alter table public.branch_business_hours enable row level security;
alter table public.service_categories enable row level security;
alter table public.audit_logs enable row level security;

revoke all on all tables in schema public from anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;

grant select, update (display_name, legal_name, updated_at) on public.organizations to authenticated;
grant select on public.branches, public.user_profiles, public.organization_memberships, public.membership_branches, public.role_capabilities, public.organization_onboarding, public.audit_logs to authenticated;
grant update (current_step, updated_at) on public.organization_onboarding to authenticated;
grant select, insert, update on public.branch_business_hours, public.service_categories to authenticated;

create policy organizations_select_member on public.organizations for select to authenticated
  using (private.has_org_access(id));
create policy organizations_update_admin on public.organizations for update to authenticated
  using (private.has_org_role(id, array['organization_owner', 'organization_admin']))
  with check (private.has_org_role(id, array['organization_owner', 'organization_admin']));

create policy branches_select_assigned on public.branches for select to authenticated
  using (private.has_branch_access(organization_id, id));

create policy profiles_select_self on public.user_profiles for select to authenticated
  using (auth_user_id = (select auth.uid()));

create policy memberships_select_self_or_admin on public.organization_memberships for select to authenticated
  using (
    user_profile_id = (select private.current_user_profile_id())
    or private.has_org_role(organization_id, array['organization_owner', 'organization_admin'])
  );

create policy membership_branches_select_self_or_admin on public.membership_branches for select to authenticated
  using (
    exists (
      select 1 from public.organization_memberships m
      where m.id = membership_id
        and m.organization_id = organization_id
        and m.user_profile_id = (select private.current_user_profile_id())
    )
    or private.has_org_role(organization_id, array['organization_owner', 'organization_admin'])
  );

create policy role_capabilities_select_authenticated on public.role_capabilities for select to authenticated using (true);

create policy onboarding_select_owner on public.organization_onboarding for select to authenticated
  using (created_by = (select auth.uid()) and private.has_org_role(organization_id, array['organization_owner']));
create policy onboarding_update_owner on public.organization_onboarding for update to authenticated
  using (created_by = (select auth.uid()) and private.has_org_role(organization_id, array['organization_owner']))
  with check (created_by = (select auth.uid()) and private.has_org_role(organization_id, array['organization_owner']));

create policy branch_hours_select_assigned on public.branch_business_hours for select to authenticated
  using (private.has_branch_access(organization_id, branch_id));
create policy branch_hours_insert_setup_roles on public.branch_business_hours for insert to authenticated
  with check (
    private.has_org_role(organization_id, array['organization_owner', 'organization_admin'])
    or private.has_org_role(organization_id, array['branch_manager']) and private.has_branch_access(organization_id, branch_id)
  );
create policy branch_hours_update_setup_roles on public.branch_business_hours for update to authenticated
  using (
    private.has_org_role(organization_id, array['organization_owner', 'organization_admin'])
    or private.has_org_role(organization_id, array['branch_manager']) and private.has_branch_access(organization_id, branch_id)
  )
  with check (
    private.has_org_role(organization_id, array['organization_owner', 'organization_admin'])
    or private.has_org_role(organization_id, array['branch_manager']) and private.has_branch_access(organization_id, branch_id)
  );

create policy categories_select_member on public.service_categories for select to authenticated
  using (private.has_org_access(organization_id));
create policy categories_insert_admin on public.service_categories for insert to authenticated
  with check (private.has_org_role(organization_id, array['organization_owner', 'organization_admin']));
create policy categories_update_admin on public.service_categories for update to authenticated
  using (private.has_org_role(organization_id, array['organization_owner', 'organization_admin']))
  with check (private.has_org_role(organization_id, array['organization_owner', 'organization_admin']));

create policy audit_logs_select_admin on public.audit_logs for select to authenticated
  using (private.has_org_role(organization_id, array['organization_owner', 'organization_admin']));

create or replace function public.start_organization_onboarding(owner_name text, organization_name text)
returns table (organization_id uuid, current_step smallint)
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := auth.uid();
  profile_id uuid;
  existing_org uuid;
  existing_step smallint;
  new_org uuid;
begin
  if caller_id is null then
    raise exception using errcode = '28000', message = 'Authentication required';
  end if;
  if owner_name is null or length(btrim(owner_name)) not between 1 and 120
     or organization_name is null or length(btrim(organization_name)) not between 2 and 120 then
    raise exception using errcode = '22023', message = 'Invalid onboarding details';
  end if;

  insert into public.user_profiles(auth_user_id, display_name)
  values (caller_id, btrim(owner_name))
  on conflict (auth_user_id) do update
    set display_name = case when btrim(public.user_profiles.display_name) = '' then excluded.display_name else public.user_profiles.display_name end
  returning id into profile_id;

  select o.organization_id, o.current_step into existing_org, existing_step
  from public.organization_onboarding o
  where o.created_by = caller_id and o.status = 'in_progress'
  limit 1;
  if existing_org is not null then
    return query select existing_org, existing_step;
    return;
  end if;
  if exists (
    select 1 from public.organization_memberships m
    join public.user_profiles p on p.id = m.user_profile_id
    join public.organizations o on o.id = m.organization_id
    where p.auth_user_id = caller_id and m.status = 'active' and o.status = 'active'
  ) then
    raise exception using errcode = '42501', message = 'An active organization is already linked to this account';
  end if;

  insert into public.organizations(display_name, created_by)
  values (btrim(organization_name), caller_id)
  returning id into new_org;

  insert into public.organization_memberships(organization_id, user_profile_id, role, status)
  values (new_org, profile_id, 'organization_owner', 'active');

  insert into public.organization_onboarding(organization_id, created_by, current_step, status)
  values (new_org, caller_id, 2, 'in_progress');

  insert into public.audit_logs(organization_id, actor_auth_user_id, event_name, entity_type, entity_id, details)
  values (new_org, caller_id, 'organization.onboarding_started', 'organization', new_org, jsonb_build_object('status', 'onboarding'));

  return query select new_org, 2::smallint;
end;
$$;
revoke all on function public.start_organization_onboarding(text, text) from public, anon, authenticated;
grant execute on function public.start_organization_onboarding(text, text) to authenticated;

create or replace function public.save_initial_branch(
  target_organization uuid,
  branch_name text,
  branch_code text,
  branch_time_zone text,
  address1 text,
  address2 text,
  city_name text,
  state_name text,
  postal text,
  phone_number text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := auth.uid();
  setup_row public.organization_onboarding%rowtype;
  saved_branch uuid;
begin
  if caller_id is null or not private.has_org_role(target_organization, array['organization_owner']) then
    raise exception using errcode = '42501', message = 'Not authorized';
  end if;
  if branch_name is null or length(btrim(branch_name)) not between 2 and 120
     or branch_code is null or branch_code !~ '^[A-Z0-9][A-Z0-9_-]{1,19}$'
     or branch_time_zone is null or not exists (select 1 from pg_catalog.pg_timezone_names where name = branch_time_zone) then
    raise exception using errcode = '22023', message = 'Invalid branch details';
  end if;

  select * into setup_row from public.organization_onboarding o
  where o.organization_id = target_organization and o.created_by = caller_id and o.status = 'in_progress'
  for update;
  if not found then
    raise exception using errcode = '42501', message = 'Onboarding is unavailable';
  end if;

  if setup_row.branch_id is null then
    insert into public.branches(organization_id, name, code, time_zone, address_line_1, address_line_2, city, state, postal_code, phone)
    values (target_organization, btrim(branch_name), branch_code, branch_time_zone, nullif(btrim(address1), ''), nullif(btrim(address2), ''), nullif(btrim(city_name), ''), nullif(btrim(state_name), ''), nullif(btrim(postal), ''), nullif(btrim(phone_number), ''))
    returning id into saved_branch;
    update public.organization_onboarding set branch_id = saved_branch, current_step = 4
    where organization_id = target_organization;
  else
    saved_branch := setup_row.branch_id;
    update public.branches set name = btrim(branch_name), code = branch_code, time_zone = branch_time_zone,
      address_line_1 = nullif(btrim(address1), ''), address_line_2 = nullif(btrim(address2), ''), city = nullif(btrim(city_name), ''),
      state = nullif(btrim(state_name), ''), postal_code = nullif(btrim(postal), ''), phone = nullif(btrim(phone_number), '')
    where id = saved_branch and organization_id = target_organization;
    update public.organization_onboarding set current_step = 4 where organization_id = target_organization;
  end if;

  insert into public.audit_logs(organization_id, branch_id, actor_auth_user_id, event_name, entity_type, entity_id, details)
  values (target_organization, saved_branch, caller_id, 'branch.onboarding_saved', 'branch', saved_branch, jsonb_build_object('status', 'onboarding'));
  return saved_branch;
end;
$$;
revoke all on function public.save_initial_branch(uuid, text, text, text, text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.save_initial_branch(uuid, text, text, text, text, text, text, text, text, text) to authenticated;

create or replace function public.save_onboarding_business_hours(target_organization uuid, target_branch uuid, hours jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := auth.uid();
  setup_row public.organization_onboarding%rowtype;
  entry jsonb;
  day_number integer;
  open_value text;
  close_value text;
  closed_value boolean;
  day_count integer := 0;
  seen_days integer[] := array[]::integer[];
begin
  if caller_id is null or not private.has_org_role(target_organization, array['organization_owner']) then
    raise exception using errcode = '42501', message = 'Not authorized';
  end if;
  if jsonb_typeof(hours) <> 'array' or jsonb_array_length(hours) <> 7 then
    raise exception using errcode = '22023', message = 'Exactly seven weekday entries are required';
  end if;
  select * into setup_row from public.organization_onboarding o
  where o.organization_id = target_organization and o.created_by = caller_id and o.status = 'in_progress'
  for update;
  if not found or setup_row.branch_id is distinct from target_branch then
    raise exception using errcode = '42501', message = 'Onboarding branch is unavailable';
  end if;

  for entry in select value from jsonb_array_elements(hours) loop
    if jsonb_typeof(entry->'day') <> 'number' or jsonb_typeof(entry->'closed') <> 'boolean' then
      raise exception using errcode = '22023', message = 'Invalid weekday entry';
    end if;
    day_number := (entry->>'day')::integer;
    closed_value := (entry->>'closed')::boolean;
    open_value := nullif(entry->>'opensAt', '');
    close_value := nullif(entry->>'closesAt', '');
    if day_number < 0 or day_number > 6 or day_number = any(seen_days) then
      raise exception using errcode = '22023', message = 'Weekday entries must be unique';
    end if;
    if closed_value then
      if open_value is not null or close_value is not null then
        raise exception using errcode = '22023', message = 'Closed weekdays must not include times';
      end if;
    else
      if open_value !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or close_value !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or open_value >= close_value then
        raise exception using errcode = '22023', message = 'Open weekdays require valid opening and closing times';
      end if;
    end if;
    seen_days := array_append(seen_days, day_number);
    day_count := day_count + 1;
    insert into public.branch_business_hours(organization_id, branch_id, day_of_week, opens_at, closes_at, is_closed)
    values (target_organization, target_branch, day_number, open_value::time, close_value::time, closed_value)
    on conflict (organization_id, branch_id, day_of_week) do update
      set opens_at = excluded.opens_at, closes_at = excluded.closes_at, is_closed = excluded.is_closed;
  end loop;
  if day_count <> 7 then raise exception using errcode = '22023', message = 'All weekdays are required'; end if;

  update public.organization_onboarding set current_step = 5 where organization_id = target_organization;
  insert into public.audit_logs(organization_id, branch_id, actor_auth_user_id, event_name, entity_type, entity_id, details)
  values (target_organization, target_branch, caller_id, 'branch.onboarding_hours_saved', 'branch', target_branch, jsonb_build_object('weekday_count', day_count));
end;
$$;
revoke all on function public.save_onboarding_business_hours(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.save_onboarding_business_hours(uuid, uuid, jsonb) to authenticated;

create or replace function public.save_onboarding_categories(target_organization uuid, category_names text[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := auth.uid();
  setup_row public.organization_onboarding%rowtype;
  category_name text;
  inserted_count integer := 0;
begin
  if caller_id is null or not private.has_org_role(target_organization, array['organization_owner']) then
    raise exception using errcode = '42501', message = 'Not authorized';
  end if;
  if category_names is null or cardinality(category_names) < 1 or cardinality(category_names) > 20 then
    raise exception using errcode = '22023', message = 'Invalid service categories';
  end if;
  select * into setup_row from public.organization_onboarding o
  where o.organization_id = target_organization and o.created_by = caller_id and o.status = 'in_progress'
  for update;
  if not found then
    raise exception using errcode = '42501', message = 'Onboarding is unavailable';
  end if;

  foreach category_name in array category_names loop
    if category_name is null or length(btrim(category_name)) not between 2 and 80 then
      raise exception using errcode = '22023', message = 'Invalid service categories';
    end if;
    insert into public.service_categories(organization_id, name)
    values (target_organization, btrim(category_name))
    on conflict (organization_id, (lower(name))) do nothing;
    if found then inserted_count := inserted_count + 1; end if;
  end loop;

  update public.organization_onboarding set current_step = 6 where organization_id = target_organization;
  insert into public.audit_logs(organization_id, actor_auth_user_id, event_name, entity_type, entity_id, details)
  values (target_organization, caller_id, 'catalog.onboarding_categories_saved', 'organization', target_organization, jsonb_build_object('submitted_count', cardinality(category_names)));
  return inserted_count;
end;
$$;
revoke all on function public.save_onboarding_categories(uuid, text[]) from public, anon, authenticated;
grant execute on function public.save_onboarding_categories(uuid, text[]) to authenticated;

create or replace function public.complete_organization_onboarding(target_organization uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := auth.uid();
  setup_row public.organization_onboarding%rowtype;
  hours_count integer;
  category_count integer;
begin
  if caller_id is null or not private.has_org_role(target_organization, array['organization_owner']) then
    raise exception using errcode = '42501', message = 'Not authorized';
  end if;
  select * into setup_row from public.organization_onboarding o
  where o.organization_id = target_organization and o.created_by = caller_id
  for update;
  if not found then
    raise exception using errcode = '42501', message = 'Onboarding is unavailable';
  end if;
  if setup_row.status = 'completed' then return; end if;
  if setup_row.branch_id is null then
    raise exception using errcode = '23514', message = 'First branch is required';
  end if;
  select count(*) into hours_count from public.branch_business_hours h
  where h.organization_id = target_organization and h.branch_id = setup_row.branch_id;
  select count(*) into category_count from public.service_categories c
  where c.organization_id = target_organization and c.status = 'active';
  if hours_count <> 7 or category_count < 1 then
    raise exception using errcode = '23514', message = 'Business hours and at least one service category are required';
  end if;

  update public.branches set status = 'active' where id = setup_row.branch_id and organization_id = target_organization;
  update public.organizations set status = 'active' where id = target_organization;
  update public.organization_onboarding set current_step = 6, status = 'completed' where organization_id = target_organization;
  insert into public.audit_logs(organization_id, branch_id, actor_auth_user_id, event_name, entity_type, entity_id, details)
  values (target_organization, setup_row.branch_id, caller_id, 'organization.onboarding_completed', 'organization', target_organization, jsonb_build_object('status', 'active'));
end;
$$;
revoke all on function public.complete_organization_onboarding(uuid) from public, anon, authenticated;
grant execute on function public.complete_organization_onboarding(uuid) to authenticated;

insert into public.role_capabilities(role, capability) values
  ('organization_owner', 'organization.read'), ('organization_owner', 'organization.manage'), ('organization_owner', 'branch.read'), ('organization_owner', 'branch.manage'), ('organization_owner', 'onboarding.manage'), ('organization_owner', 'category.read'), ('organization_owner', 'category.manage'), ('organization_owner', 'membership.read'), ('organization_owner', 'membership.manage'),
  ('organization_admin', 'organization.read'), ('organization_admin', 'branch.read'), ('organization_admin', 'branch.manage'), ('organization_admin', 'category.read'), ('organization_admin', 'category.manage'), ('organization_admin', 'membership.read'), ('organization_admin', 'membership.manage'),
  ('branch_manager', 'branch.read'), ('branch_manager', 'branch.hours.manage'),
  ('receptionist', 'branch.read'),
  ('stylist_therapist', 'branch.read'),
  ('inventory_manager', 'branch.read'),
  ('customer', 'customer.portal.read');

comment on table public.organization_onboarding is 'Durable, owner-scoped setup state. One in-progress setup per owner prevents duplicate initial organizations.';
comment on table public.branch_business_hours is 'Branch-local weekly hours, one row per weekday; all seven weekdays are required to complete initial onboarding.';
comment on table public.role_capabilities is 'Application-controlled capability templates; membership role values are not taken from user metadata.';
comment on table public.audit_logs is 'Append-only setup/security evidence. Application users have read access by role and no direct insert/update/delete grants.';
