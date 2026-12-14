-- Organization service definitions and branch availability. Categories are
-- already owned by the organization/onboarding migration and are extended here.

alter table public.organizations
  add constraint organizations_id_currency_unique unique (id, default_currency);

alter table public.service_categories enable row level security;
revoke insert, update on public.service_categories from authenticated;
grant insert (organization_id, name) on public.service_categories to authenticated;
grant update (name, status) on public.service_categories to authenticated;

create table public.staff_profiles (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  user_profile_id uuid references public.user_profiles(id) on delete restrict,
  display_name text not null check (length(btrim(display_name)) between 1 and 120),
  status text not null default 'active' check (status in ('active', 'inactive')),
  created_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
  updated_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id)
);
create unique index staff_profiles_org_user_unique
  on public.staff_profiles(organization_id, user_profile_id) where user_profile_id is not null;

create table public.staff_branch_assignments (
  organization_id uuid not null,
  branch_id uuid not null,
  staff_id uuid not null,
  active_from date not null default current_date,
  active_until date,
  created_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  primary key (organization_id, branch_id, staff_id),
  foreign key (organization_id, branch_id) references public.branches(organization_id, id) on delete restrict,
  foreign key (organization_id, staff_id) references public.staff_profiles(organization_id, id) on delete restrict,
  check (active_until is null or active_until >= active_from)
);
create index staff_branch_assignments_branch_active_idx
  on public.staff_branch_assignments(organization_id, branch_id, staff_id, active_from, active_until);

create table public.services (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  category_id uuid not null,
  name text not null check (length(btrim(name)) between 2 and 120),
  description text not null default '' check (length(description) <= 2000),
  default_duration_minutes integer not null check (default_duration_minutes between 1 and 1440),
  default_price_amount numeric(19,4) not null check (default_price_amount >= 0),
  currency char(3) not null default 'INR' check (currency = upper(currency)),
  buffer_minutes integer not null default 0 check (buffer_minutes between 0 and 240),
  status text not null default 'active' check (status in ('active', 'inactive')),
  created_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
  updated_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  foreign key (organization_id, category_id) references public.service_categories(organization_id, id) on delete restrict,
  foreign key (organization_id, currency) references public.organizations(id, default_currency) on update restrict
);
create unique index services_org_name_unique on public.services(organization_id, lower(name));
create index services_org_category_status_idx on public.services(organization_id, category_id, status, name);

create table public.branch_services (
  organization_id uuid not null,
  branch_id uuid not null,
  service_id uuid not null,
  is_enabled boolean not null default true,
  price_override_amount numeric(19,4) check (price_override_amount is null or price_override_amount >= 0),
  duration_override_minutes integer check (duration_override_minutes is null or duration_override_minutes between 1 and 1440),
  created_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
  updated_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (branch_id, service_id),
  unique (organization_id, branch_id, service_id),
  foreign key (organization_id, branch_id) references public.branches(organization_id, id) on delete restrict,
  foreign key (organization_id, service_id) references public.services(organization_id, id) on delete restrict
);
create index branch_services_catalog_idx on public.branch_services(organization_id, branch_id, is_enabled, service_id);

create table public.staff_service_eligibility (
  organization_id uuid not null,
  branch_id uuid not null,
  staff_id uuid not null,
  service_id uuid not null,
  status text not null default 'active' check (status in ('active', 'inactive')),
  created_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
  updated_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (organization_id, branch_id, staff_id, service_id),
  foreign key (organization_id, branch_id, staff_id)
    references public.staff_branch_assignments(organization_id, branch_id, staff_id) on delete restrict,
  foreign key (organization_id, branch_id, service_id)
    references public.branch_services(organization_id, branch_id, service_id) on delete restrict
);
create index staff_service_eligibility_service_idx
  on public.staff_service_eligibility(organization_id, branch_id, service_id, status, staff_id);

create or replace function private.set_catalog_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end;
$$;
revoke all on function private.set_catalog_updated_at() from public, anon, authenticated;
create trigger staff_profiles_set_updated_at before update on public.staff_profiles
  for each row execute function private.set_catalog_updated_at();
create trigger services_set_updated_at before update on public.services
  for each row execute function private.set_catalog_updated_at();
create trigger branch_services_set_updated_at before update on public.branch_services
  for each row execute function private.set_catalog_updated_at();
create trigger staff_service_eligibility_set_updated_at before update on public.staff_service_eligibility
  for each row execute function private.set_catalog_updated_at();

alter table public.staff_profiles enable row level security;
alter table public.staff_branch_assignments enable row level security;
alter table public.services enable row level security;
alter table public.branch_services enable row level security;
alter table public.staff_service_eligibility enable row level security;

revoke all on public.staff_profiles, public.staff_branch_assignments, public.services,
  public.branch_services, public.staff_service_eligibility from anon, authenticated;
grant select on public.staff_profiles, public.staff_branch_assignments, public.services,
  public.branch_services, public.staff_service_eligibility to authenticated;
grant insert (organization_id, user_profile_id, display_name, status)
  on public.staff_profiles to authenticated;
grant insert (organization_id, branch_id, staff_id, active_from, active_until)
  on public.staff_branch_assignments to authenticated;
grant insert (organization_id, category_id, name, description, default_duration_minutes,
  default_price_amount, currency, buffer_minutes, status)
  on public.services to authenticated;
grant update (category_id, name, description, default_duration_minutes, default_price_amount,
  buffer_minutes, status) on public.services to authenticated;
grant insert (organization_id, branch_id, service_id, is_enabled, price_override_amount,
  duration_override_minutes) on public.branch_services to authenticated;
grant update (is_enabled, price_override_amount, duration_override_minutes)
  on public.branch_services to authenticated;
grant insert (organization_id, branch_id, staff_id, service_id, status)
  on public.staff_service_eligibility to authenticated;
grant update (status) on public.staff_service_eligibility to authenticated;

create policy services_select_staff on public.services for select to authenticated
  using (private.has_org_role(organization_id,
    array['organization_owner', 'organization_admin', 'branch_manager', 'receptionist', 'stylist_therapist', 'inventory_manager']));
create policy services_insert_admin on public.services for insert to authenticated
  with check (private.has_org_role(organization_id, array['organization_owner', 'organization_admin']));
create policy services_update_admin on public.services for update to authenticated
  using (private.has_org_role(organization_id, array['organization_owner', 'organization_admin']))
  with check (private.has_org_role(organization_id, array['organization_owner', 'organization_admin']));

create policy branch_services_select_assigned on public.branch_services for select to authenticated
  using (private.has_branch_access(organization_id, branch_id)
    and private.has_org_role(organization_id,
      array['organization_owner', 'organization_admin', 'branch_manager', 'receptionist', 'stylist_therapist', 'inventory_manager']));
create policy branch_services_insert_managers on public.branch_services for insert to authenticated
  with check (
    private.has_org_role(organization_id, array['organization_owner', 'organization_admin'])
    or (private.has_org_role(organization_id, array['branch_manager']) and private.has_branch_access(organization_id, branch_id))
  );
create policy branch_services_update_managers on public.branch_services for update to authenticated
  using (
    private.has_org_role(organization_id, array['organization_owner', 'organization_admin'])
    or (private.has_org_role(organization_id, array['branch_manager']) and private.has_branch_access(organization_id, branch_id))
  )
  with check (
    private.has_org_role(organization_id, array['organization_owner', 'organization_admin'])
    or (private.has_org_role(organization_id, array['branch_manager']) and private.has_branch_access(organization_id, branch_id))
  );

create policy staff_profiles_select_catalog_managers on public.staff_profiles for select to authenticated
  using (
    private.has_org_role(organization_id, array['organization_owner', 'organization_admin'])
    or (
      private.has_org_role(organization_id, array['branch_manager'])
      and exists (
        select 1 from public.staff_branch_assignments a
        join public.branches b on b.organization_id = a.organization_id and b.id = a.branch_id
        where a.organization_id = staff_profiles.organization_id
          and a.staff_id = staff_profiles.id
          and private.has_branch_access(a.organization_id, a.branch_id)
          and a.active_from <= (now() at time zone b.time_zone)::date
          and (a.active_until is null or a.active_until >= (now() at time zone b.time_zone)::date)
      )
    )
  );
create policy staff_profiles_insert_admin on public.staff_profiles for insert to authenticated
  with check (private.has_org_role(organization_id, array['organization_owner', 'organization_admin']));
create policy staff_profiles_update_admin on public.staff_profiles for update to authenticated
  using (private.has_org_role(organization_id, array['organization_owner', 'organization_admin']))
  with check (private.has_org_role(organization_id, array['organization_owner', 'organization_admin']));

create policy staff_branch_assignments_select_assigned on public.staff_branch_assignments for select to authenticated
  using (private.has_branch_access(organization_id, branch_id)
    and private.has_org_role(organization_id, array['organization_owner', 'organization_admin', 'branch_manager']));
create policy staff_branch_assignments_insert_admin on public.staff_branch_assignments for insert to authenticated
  with check (private.has_org_role(organization_id, array['organization_owner', 'organization_admin']));
create policy staff_branch_assignments_update_admin on public.staff_branch_assignments for update to authenticated
  using (private.has_org_role(organization_id, array['organization_owner', 'organization_admin']))
  with check (private.has_org_role(organization_id, array['organization_owner', 'organization_admin']));

create policy staff_service_eligibility_select_managers on public.staff_service_eligibility for select to authenticated
  using (private.has_branch_access(organization_id, branch_id)
    and private.has_org_role(organization_id, array['organization_owner', 'organization_admin', 'branch_manager']));
create policy staff_service_eligibility_insert_managers on public.staff_service_eligibility for insert to authenticated
  with check (
    private.has_org_role(organization_id, array['organization_owner', 'organization_admin'])
    or (private.has_org_role(organization_id, array['branch_manager']) and private.has_branch_access(organization_id, branch_id))
  );
create policy staff_service_eligibility_update_managers on public.staff_service_eligibility for update to authenticated
  using (
    private.has_org_role(organization_id, array['organization_owner', 'organization_admin'])
    or (private.has_org_role(organization_id, array['branch_manager']) and private.has_branch_access(organization_id, branch_id))
  )
  with check (
    private.has_org_role(organization_id, array['organization_owner', 'organization_admin'])
    or (private.has_org_role(organization_id, array['branch_manager']) and private.has_branch_access(organization_id, branch_id))
  );

create or replace function private.validate_staff_service_eligibility()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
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
  return new;
end;
$$;
revoke all on function private.validate_staff_service_eligibility() from public, anon, authenticated;
create trigger staff_service_eligibility_validate before insert or update on public.staff_service_eligibility
  for each row execute function private.validate_staff_service_eligibility();

create or replace function public.create_service_with_branch(
  p_organization_id uuid,
  p_branch_id uuid,
  p_category_id uuid,
  p_name text,
  p_description text,
  p_duration_minutes integer,
  p_price_amount numeric,
  p_currency char(3),
  p_buffer_minutes integer,
  p_status text
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  new_service_id uuid;
begin
  if auth.uid() is null then
    raise exception using errcode = '28000', message = 'Authentication required';
  end if;
  insert into public.services (
    organization_id, category_id, name, description, default_duration_minutes,
    default_price_amount, currency, buffer_minutes, status
  ) values (
    p_organization_id, p_category_id, btrim(p_name), coalesce(p_description, ''),
    p_duration_minutes, p_price_amount, p_currency, p_buffer_minutes, p_status
  ) returning id into new_service_id;
  insert into public.branch_services (organization_id, branch_id, service_id, is_enabled)
    values (p_organization_id, p_branch_id, new_service_id, true);
  return new_service_id;
end;
$$;
revoke all on function public.create_service_with_branch(uuid, uuid, uuid, text, text, integer, numeric, char, integer, text) from public, anon, authenticated;
grant execute on function public.create_service_with_branch(uuid, uuid, uuid, text, text, integer, numeric, char, integer, text) to authenticated;

create or replace function public.create_staff_provider_for_branch(
  p_organization_id uuid,
  p_branch_id uuid,
  p_display_name text
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  new_staff_id uuid;
  assignment_count integer;
begin
  if auth.uid() is null then
    raise exception using errcode = '28000', message = 'Authentication required';
  end if;
  insert into public.staff_profiles (organization_id, display_name)
    values (p_organization_id, btrim(p_display_name)) returning id into new_staff_id;
  insert into public.staff_branch_assignments (organization_id, branch_id, staff_id, active_from)
    select p_organization_id, p_branch_id, new_staff_id, (now() at time zone b.time_zone)::date
    from public.branches b
    where b.organization_id = p_organization_id and b.id = p_branch_id;
  get diagnostics assignment_count = row_count;
  if assignment_count <> 1 then
    raise exception using errcode = '23503', message = 'Branch assignment was not created';
  end if;
  return new_staff_id;
end;
$$;
revoke all on function public.create_staff_provider_for_branch(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.create_staff_provider_for_branch(uuid, uuid, text) to authenticated;

create or replace function public.update_branch_service(
  p_organization_id uuid,
  p_branch_id uuid,
  p_service_id uuid,
  p_is_enabled boolean,
  p_price_override_amount numeric,
  p_duration_override_minutes integer
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception using errcode = '28000', message = 'Authentication required';
  end if;
  if p_is_enabled and not exists (
    select 1 from public.services s
    where s.organization_id = p_organization_id and s.id = p_service_id and s.status = 'active'
  ) then
    raise exception using errcode = '23514', message = 'Only an active service can be enabled at a branch';
  end if;
  insert into public.branch_services (
    organization_id, branch_id, service_id, is_enabled, price_override_amount, duration_override_minutes
  ) values (
    p_organization_id, p_branch_id, p_service_id, p_is_enabled, p_price_override_amount, p_duration_override_minutes
  )
  on conflict (branch_id, service_id) do update set
    is_enabled = excluded.is_enabled,
    price_override_amount = excluded.price_override_amount,
    duration_override_minutes = excluded.duration_override_minutes;

  if not p_is_enabled then
    update public.staff_service_eligibility e set status = 'inactive'
    where e.organization_id = p_organization_id and e.branch_id = p_branch_id
      and e.service_id = p_service_id and e.status = 'active';
  end if;
end;
$$;
revoke all on function public.update_branch_service(uuid, uuid, uuid, boolean, numeric, integer) from public, anon, authenticated;
grant execute on function public.update_branch_service(uuid, uuid, uuid, boolean, numeric, integer) to authenticated;

create or replace function public.set_service_staff_eligibility(
  p_organization_id uuid,
  p_branch_id uuid,
  p_service_id uuid,
  p_staff_ids uuid[]
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  selected_ids uuid[] := coalesce(p_staff_ids, array[]::uuid[]);
  assigned_count integer;
begin
  if auth.uid() is null then
    raise exception using errcode = '28000', message = 'Authentication required';
  end if;
  if cardinality(selected_ids) > 100 then
    raise exception using errcode = '22023', message = 'Too many staff assignments';
  end if;
  if not exists (
    select 1 from public.branch_services bs
    where bs.organization_id = p_organization_id and bs.branch_id = p_branch_id
      and bs.service_id = p_service_id and bs.is_enabled
  ) then
    raise exception using errcode = '23514', message = 'Enable this service at the branch before assigning staff';
  end if;
  if exists (
    select requested.staff_id
    from (select distinct unnest(selected_ids) as staff_id) requested
    where not exists (
      select 1 from public.staff_profiles p
      join public.staff_branch_assignments a
        on a.organization_id = p.organization_id and a.staff_id = p.id
      join public.branches b on b.organization_id = a.organization_id and b.id = a.branch_id
      where p.organization_id = p_organization_id and p.id = requested.staff_id
        and p.status = 'active' and a.branch_id = p_branch_id
        and a.active_from <= (now() at time zone b.time_zone)::date
        and (a.active_until is null or a.active_until >= (now() at time zone b.time_zone)::date)
    )
  ) then
    raise exception using errcode = '23514', message = 'Select active staff assigned to this branch';
  end if;

  update public.staff_service_eligibility e
    set status = 'inactive'
    where e.organization_id = p_organization_id and e.branch_id = p_branch_id
      and e.service_id = p_service_id and e.status = 'active'
      and not (e.staff_id = any(selected_ids));

  insert into public.staff_service_eligibility (
    organization_id, branch_id, staff_id, service_id, status
  )
  select p_organization_id, p_branch_id, requested.staff_id, p_service_id, 'active'
  from (select distinct unnest(selected_ids) as staff_id) requested
  on conflict (organization_id, branch_id, staff_id, service_id)
  do update set status = 'active';

  select count(*)::integer into assigned_count from (select distinct unnest(selected_ids) as staff_id) selected;
  return assigned_count;
end;
$$;
revoke all on function public.set_service_staff_eligibility(uuid, uuid, uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.set_service_staff_eligibility(uuid, uuid, uuid, uuid[]) to authenticated;

create or replace function private.audit_catalog_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
  target_org uuid;
  target_branch uuid;
  target_id uuid;
  details jsonb := '{}'::jsonb;
  event text;
begin
  if actor_id is null then
    raise exception using errcode = '28000', message = 'Authenticated actor required';
  end if;
  target_org := new.organization_id;
  event := replace(tg_table_name, '_', '.') || '.' || lower(tg_op);

  if tg_table_name = 'branch_services' then
    target_branch := new.branch_id;
    target_id := new.service_id;
    details := jsonb_build_object(
      'is_enabled', new.is_enabled,
      'price_override_amount', new.price_override_amount,
      'duration_override_minutes', new.duration_override_minutes
    );
  elsif tg_table_name = 'staff_service_eligibility' then
    target_branch := new.branch_id;
    target_id := new.service_id;
    details := jsonb_build_object('staff_id', new.staff_id, 'status', new.status);
  elsif tg_table_name = 'services' then
    target_id := new.id;
    details := jsonb_build_object(
      'category_id', new.category_id,
      'name', new.name,
      'default_duration_minutes', new.default_duration_minutes,
      'default_price_amount', new.default_price_amount::text,
      'currency', new.currency,
      'buffer_minutes', new.buffer_minutes,
      'status', new.status
    );
  elsif tg_table_name = 'service_categories' then
    target_id := new.id;
    details := jsonb_build_object('name', new.name, 'status', new.status);
  end if;

  insert into public.audit_logs (
    organization_id, branch_id, actor_auth_user_id, event_name, entity_type, entity_id, details
  ) values (target_org, target_branch, actor_id, event, tg_table_name, target_id, details);
  return new;
end;
$$;
revoke all on function private.audit_catalog_change() from public, anon, authenticated;
create trigger service_categories_audit after insert or update on public.service_categories
  for each row execute function private.audit_catalog_change();
create trigger services_audit after insert or update on public.services
  for each row execute function private.audit_catalog_change();
create trigger branch_services_audit after insert or update on public.branch_services
  for each row execute function private.audit_catalog_change();
create trigger staff_service_eligibility_audit after insert or update on public.staff_service_eligibility
  for each row execute function private.audit_catalog_change();

insert into public.role_capabilities(role, capability) values
  ('organization_owner', 'service.read'), ('organization_owner', 'service.manage'),
  ('organization_owner', 'branch.service.manage'), ('organization_owner', 'service.staff.assign'),
  ('organization_owner', 'staff.profile.manage'),
  ('organization_admin', 'service.read'), ('organization_admin', 'service.manage'),
  ('organization_admin', 'branch.service.manage'), ('organization_admin', 'service.staff.assign'),
  ('organization_admin', 'staff.profile.manage'),
  ('branch_manager', 'service.read'), ('branch_manager', 'branch.service.manage'),
  ('branch_manager', 'service.staff.assign'),
  ('receptionist', 'service.read'),
  ('stylist_therapist', 'service.read'),
  ('inventory_manager', 'service.read')
on conflict (role, capability) do nothing;

comment on table public.services is 'Organization-wide service definitions. Branch availability and price/duration overrides live in branch_services.';
comment on table public.branch_services is 'Branch-specific service availability and optional price/duration overrides.';
comment on table public.staff_profiles is 'Staff identity base needed for service eligibility; full staff operations are added in the staff module.';
comment on table public.staff_service_eligibility is 'Active staff who may perform a service at a branch where that service is enabled.';
