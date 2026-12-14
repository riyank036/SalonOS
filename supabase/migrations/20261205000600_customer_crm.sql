-- Customer identity is organization-wide; branch profiles gate branch access.
begin;

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  display_name text not null check (length(btrim(display_name)) between 2 and 120),
  normalized_name text generated always as (lower(btrim(display_name))) stored,
  phone text,
  normalized_phone text,
  email text,
  normalized_email text generated always as (lower(btrim(email))) stored,
  status text not null default 'active' check (status in ('active', 'inactive')),
  created_branch_id uuid,
  created_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
  updated_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  foreign key (organization_id, created_branch_id)
    references public.branches(organization_id, id) on delete restrict,
  check (phone is null or (phone = btrim(phone) and phone ~ '^[+]?[0-9(). -]{7,30}$')),
  check (email is null or (
    email = lower(btrim(email)) and length(email) <= 254
    and email ~ '^[^[:space:]@]+@[^[:space:]@]+$'
  )),
  check (normalized_phone is null or normalized_phone ~ '^[+]?[0-9]{7,15}$')
);
create unique index customers_org_phone_unique
  on public.customers(organization_id, normalized_phone) where normalized_phone is not null;
create unique index customers_org_email_unique
  on public.customers(organization_id, normalized_email) where normalized_email is not null;
create index customers_org_name_prefix_idx
  on public.customers(organization_id, normalized_name text_pattern_ops);
create index customers_org_status_idx on public.customers(organization_id, status, created_at desc);

create table public.customer_branch_profiles (
  organization_id uuid not null,
  branch_id uuid not null,
  customer_id uuid not null,
  preferred_staff_id uuid,
  preferred_contact_channel text not null default 'none'
    check (preferred_contact_channel in ('none', 'phone', 'email', 'whatsapp')),
  created_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
  updated_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (branch_id, customer_id),
  unique (organization_id, branch_id, customer_id),
  foreign key (organization_id, branch_id)
    references public.branches(organization_id, id) on delete restrict,
  foreign key (organization_id, customer_id)
    references public.customers(organization_id, id) on delete restrict,
  foreign key (organization_id, branch_id, preferred_staff_id)
    references public.staff_branch_assignments(organization_id, branch_id, staff_id) on delete restrict
);
create index customer_branch_profiles_scope_idx
  on public.customer_branch_profiles(organization_id, branch_id, customer_id);

create table public.customer_notes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  branch_id uuid,
  customer_id uuid not null,
  note_type text not null check (note_type in ('preference', 'service', 'general')),
  content text not null check (length(btrim(content)) between 1 and 1000),
  visibility text not null check (visibility in ('branch', 'organization', 'restricted')),
  created_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  foreign key (organization_id, customer_id)
    references public.customers(organization_id, id) on delete restrict,
  foreign key (organization_id, branch_id)
    references public.branches(organization_id, id) on delete restrict,
  check (
    (visibility = 'organization' and branch_id is null)
    or (visibility in ('branch', 'restricted') and branch_id is not null)
  )
);
create index customer_notes_history_idx on public.customer_notes(organization_id, customer_id, created_at desc);
create index customer_notes_branch_idx on public.customer_notes(organization_id, branch_id, visibility, created_at desc);

-- Consent rows are immutable events. A revocation is another row, not an edit.
create table public.customer_consents (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  customer_id uuid not null,
  channel text not null check (channel in ('phone', 'email', 'whatsapp')),
  purpose text not null check (purpose in ('appointment_updates', 'marketing')),
  status text not null check (status in ('granted', 'revoked')),
  evidence_reference text not null default '' check (length(evidence_reference) <= 200),
  recorded_at timestamptz not null default now(),
  revoked_at timestamptz,
  created_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
  foreign key (organization_id, customer_id)
    references public.customers(organization_id, id) on delete restrict,
  check ((status = 'granted' and revoked_at is null) or (status = 'revoked' and revoked_at is not null))
);
create index customer_consents_current_lookup_idx
  on public.customer_consents(organization_id, customer_id, channel, purpose, recorded_at desc);

create or replace function private.normalize_customer_contact()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.email := nullif(lower(btrim(new.email)), '');
  new.phone := nullif(btrim(new.phone), '');
  if new.phone is null then
    new.normalized_phone := null;
  else
    new.normalized_phone := (case when left(new.phone, 1) = '+' then '+' else '' end)
      || regexp_replace(new.phone, '[^0-9]', '', 'g');
    if new.normalized_phone !~ '^[+]?[0-9]{7,15}$' then
      raise exception using errcode = '23514', message = 'Customer phone must contain 7 to 15 digits';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.normalize_customer_contact() from public, anon, authenticated;
create trigger customers_normalize_contact before insert or update of email, phone on public.customers
  for each row execute function private.normalize_customer_contact();

create or replace function private.validate_customer_branch_profile()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  customer_email text;
  customer_phone text;
  branch_zone text;
begin
  select c.email, c.phone into customer_email, customer_phone
  from public.customers c
  where c.organization_id = new.organization_id and c.id = new.customer_id;
  if not found then
    raise exception using errcode = '23503', message = 'Customer profile is unavailable';
  end if;
  if new.preferred_contact_channel = 'email' and customer_email is null then
    raise exception using errcode = '23514', message = 'An email address is required for the preferred contact channel';
  elsif new.preferred_contact_channel in ('phone', 'whatsapp') and customer_phone is null then
    raise exception using errcode = '23514', message = 'A phone number is required for the preferred contact channel';
  end if;
  if new.preferred_staff_id is not null then
    select b.time_zone into branch_zone from public.branches b
    where b.organization_id = new.organization_id and b.id = new.branch_id and b.status = 'active';
    if branch_zone is null or not exists (
      select 1
      from public.staff_branch_assignments a
      join public.staff_profiles s on s.organization_id = a.organization_id and s.id = a.staff_id
      where a.organization_id = new.organization_id and a.branch_id = new.branch_id
        and a.staff_id = new.preferred_staff_id and s.status = 'active'
        and a.active_from <= (now() at time zone branch_zone)::date
        and (a.active_until is null or a.active_until >= (now() at time zone branch_zone)::date)
    ) then
      raise exception using errcode = '23514', message = 'Preferred staff must be active at this branch';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.validate_customer_branch_profile() from public, anon, authenticated;
create trigger customer_branch_profiles_validate before insert or update on public.customer_branch_profiles
  for each row execute function private.validate_customer_branch_profile();

create or replace function private.stamp_customer_consent()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  target_email text;
  target_phone text;
begin
  select c.email, c.phone into target_email, target_phone
  from public.customers c
  where c.organization_id = new.organization_id and c.id = new.customer_id;
  if not found then
    raise exception using errcode = '23503', message = 'Customer is unavailable';
  end if;
  if new.channel = 'email' and target_email is null then
    raise exception using errcode = '23514', message = 'An email address is required for email consent';
  elsif new.channel in ('phone', 'whatsapp') and target_phone is null then
    raise exception using errcode = '23514', message = 'A phone number is required for this consent channel';
  end if;
  new.recorded_at := now();
  new.revoked_at := case when new.status = 'revoked' then new.recorded_at else null end;
  return new;
end;
$$;
revoke all on function private.stamp_customer_consent() from public, anon, authenticated;
create trigger customer_consents_stamp before insert on public.customer_consents
  for each row execute function private.stamp_customer_consent();

alter table public.customers enable row level security;
alter table public.customer_branch_profiles enable row level security;
alter table public.customer_notes enable row level security;
alter table public.customer_consents enable row level security;
revoke all on public.customers, public.customer_branch_profiles, public.customer_notes, public.customer_consents
  from anon, authenticated;
grant select on public.customers, public.customer_branch_profiles, public.customer_notes, public.customer_consents to authenticated;
grant insert (organization_id, branch_id, customer_id, note_type, content, visibility)
  on public.customer_notes to authenticated;
grant insert (organization_id, customer_id, channel, purpose, status, evidence_reference)
  on public.customer_consents to authenticated;

create policy customers_select_scope on public.customers for select to authenticated
  using (
    private.has_org_role(organization_id, array['organization_owner', 'organization_admin'])
    or exists (
      select 1 from public.customer_branch_profiles cp
      where cp.organization_id = customers.organization_id and cp.customer_id = customers.id
        and private.has_branch_access(cp.organization_id, cp.branch_id)
    )
  );
create policy customers_update_scope on public.customers for update to authenticated
  using (
    private.has_org_role(organization_id, array['organization_owner', 'organization_admin'])
    or (
      private.has_org_role(organization_id, array['branch_manager', 'receptionist'])
      and exists (
        select 1 from public.customer_branch_profiles cp
        where cp.organization_id = customers.organization_id and cp.customer_id = customers.id
          and private.has_branch_access(cp.organization_id, cp.branch_id)
      )
    )
  )
  with check (
    private.has_org_role(organization_id, array['organization_owner', 'organization_admin'])
    or (
      private.has_org_role(organization_id, array['branch_manager', 'receptionist'])
      and exists (
        select 1 from public.customer_branch_profiles cp
        where cp.organization_id = customers.organization_id and cp.customer_id = customers.id
          and private.has_branch_access(cp.organization_id, cp.branch_id)
      )
    )
  );

create policy customer_branch_profiles_select_scope on public.customer_branch_profiles for select to authenticated
  using (
    private.has_org_role(organization_id, array['organization_owner', 'organization_admin'])
    or (
      private.has_org_role(organization_id, array['branch_manager', 'receptionist'])
      and private.has_branch_access(organization_id, branch_id)
    )
  );
create policy customer_branch_profiles_update_scope on public.customer_branch_profiles for update to authenticated
  using (
    private.has_org_role(organization_id, array['organization_owner', 'organization_admin'])
    or (
      private.has_org_role(organization_id, array['branch_manager', 'receptionist'])
      and private.has_branch_access(organization_id, branch_id)
    )
  )
  with check (
    private.has_org_role(organization_id, array['organization_owner', 'organization_admin'])
    or (
      private.has_org_role(organization_id, array['branch_manager', 'receptionist'])
      and private.has_branch_access(organization_id, branch_id)
    )
  );

create policy customer_notes_select_scope on public.customer_notes for select to authenticated
  using (
    private.has_org_role(organization_id, array['organization_owner', 'organization_admin'])
    or (
      visibility = 'branch' and branch_id is not null
      and private.has_org_role(organization_id, array['branch_manager', 'receptionist'])
      and private.has_branch_access(organization_id, branch_id)
      and exists (
        select 1 from public.customer_branch_profiles cp
        where cp.organization_id = customer_notes.organization_id
          and cp.branch_id = customer_notes.branch_id and cp.customer_id = customer_notes.customer_id
      )
    )
  );
create policy customer_notes_insert_scope on public.customer_notes for insert to authenticated
  with check (
    private.has_org_role(organization_id, array['organization_owner', 'organization_admin'])
    or (
      visibility = 'branch' and branch_id is not null
      and private.has_org_role(organization_id, array['branch_manager', 'receptionist'])
      and private.has_branch_access(organization_id, branch_id)
      and exists (
        select 1 from public.customer_branch_profiles cp
        where cp.organization_id = customer_notes.organization_id
          and cp.branch_id = customer_notes.branch_id and cp.customer_id = customer_notes.customer_id
      )
    )
  );

create policy customer_consents_select_scope on public.customer_consents for select to authenticated
  using (
    private.has_org_role(organization_id, array['organization_owner', 'organization_admin'])
    or (
      private.has_org_role(organization_id, array['branch_manager', 'receptionist'])
      and exists (
        select 1 from public.customer_branch_profiles cp
        where cp.organization_id = customer_consents.organization_id
          and cp.customer_id = customer_consents.customer_id
          and private.has_branch_access(cp.organization_id, cp.branch_id)
      )
    )
  );
create policy customer_consents_insert_scope on public.customer_consents for insert to authenticated
  with check (
    private.has_org_role(organization_id, array['organization_owner', 'organization_admin'])
    or (
      private.has_org_role(organization_id, array['branch_manager', 'receptionist'])
      and exists (
        select 1 from public.customer_branch_profiles cp
        where cp.organization_id = customer_consents.organization_id
          and cp.customer_id = customer_consents.customer_id
          and private.has_branch_access(cp.organization_id, cp.branch_id)
      )
    )
  );

create trigger customers_set_updated_at before update on public.customers
  for each row execute function private.set_catalog_updated_at();
create trigger customer_branch_profiles_set_updated_at before update on public.customer_branch_profiles
  for each row execute function private.set_catalog_updated_at();

create or replace function private.audit_customer_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
  target_branch uuid;
  target_customer uuid;
  details jsonb := '{}'::jsonb;
begin
  if actor_id is null then
    raise exception using errcode = '28000', message = 'Authenticated actor required';
  end if;
  if tg_table_name = 'customers' then
    target_customer := new.id;
    target_branch := new.created_branch_id;
    details := jsonb_build_object('status', new.status);
  elsif tg_table_name = 'customer_branch_profiles' then
    target_customer := new.customer_id;
    target_branch := new.branch_id;
    details := jsonb_build_object(
      'preferred_staff_id', new.preferred_staff_id,
      'preferred_contact_channel', new.preferred_contact_channel
    );
  elsif tg_table_name = 'customer_notes' then
    target_customer := new.customer_id;
    target_branch := new.branch_id;
    details := jsonb_build_object('note_type', new.note_type, 'visibility', new.visibility);
  elsif tg_table_name = 'customer_consents' then
    target_customer := new.customer_id;
    details := jsonb_build_object('channel', new.channel, 'purpose', new.purpose, 'status', new.status);
  end if;
  insert into public.audit_logs (
    organization_id, branch_id, actor_auth_user_id, event_name, entity_type, entity_id, details
  ) values (
    new.organization_id, target_branch, actor_id,
    'customer.' || tg_table_name || '.' || lower(tg_op), tg_table_name, target_customer, details
  );
  return new;
end;
$$;
revoke all on function private.audit_customer_change() from public, anon, authenticated;
create trigger customers_audit_change after insert or update on public.customers
  for each row execute function private.audit_customer_change();
create trigger customer_branch_profiles_audit_change after insert or update on public.customer_branch_profiles
  for each row execute function private.audit_customer_change();
create trigger customer_notes_audit_insert after insert on public.customer_notes
  for each row execute function private.audit_customer_change();
create trigger customer_consents_audit_insert after insert on public.customer_consents
  for each row execute function private.audit_customer_change();

-- Customer creation and cross-branch linking use narrow, actor-bound functions
-- so a branch worker cannot attach an unseen organization customer to their branch.
create or replace function public.create_customer_for_branch(
  p_organization_id uuid,
  p_branch_id uuid,
  p_display_name text,
  p_email text,
  p_phone text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := auth.uid();
  new_customer_id uuid;
begin
  if caller_id is null then
    raise exception using errcode = '28000', message = 'Authentication required';
  end if;
  if not private.has_org_role(p_organization_id, array['organization_owner', 'organization_admin', 'branch_manager', 'receptionist'])
     or not private.has_branch_access(p_organization_id, p_branch_id)
     or not exists (
       select 1 from public.branches b
       where b.organization_id = p_organization_id and b.id = p_branch_id and b.status = 'active'
     ) then
    raise exception using errcode = '42501', message = 'Customer creation is not available in this branch';
  end if;
  insert into public.customers (organization_id, display_name, email, phone, created_branch_id)
  values (p_organization_id, btrim(p_display_name), p_email, p_phone, p_branch_id)
  returning id into new_customer_id;
  insert into public.customer_branch_profiles (organization_id, branch_id, customer_id)
  values (p_organization_id, p_branch_id, new_customer_id);
  return new_customer_id;
exception when unique_violation then
  raise exception using errcode = '23505', message = 'Customer contact details are already registered in this organization';
end;
$$;
revoke all on function public.create_customer_for_branch(uuid, uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.create_customer_for_branch(uuid, uuid, text, text, text) to authenticated;

create or replace function public.link_customer_to_branch(
  p_organization_id uuid,
  p_branch_id uuid,
  p_customer_id uuid
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  inserted_count integer;
begin
  if auth.uid() is null then
    raise exception using errcode = '28000', message = 'Authentication required';
  end if;
  if not private.has_org_role(p_organization_id, array['organization_owner', 'organization_admin'])
     or not private.has_branch_access(p_organization_id, p_branch_id)
     or not exists (
       select 1 from public.branches b
       where b.organization_id = p_organization_id and b.id = p_branch_id and b.status = 'active'
     ) then
    raise exception using errcode = '42501', message = 'Customer linking is not available';
  end if;
  insert into public.customer_branch_profiles (organization_id, branch_id, customer_id)
  select p_organization_id, p_branch_id, c.id from public.customers c
  where c.organization_id = p_organization_id and c.id = p_customer_id
  on conflict (branch_id, customer_id) do nothing;
  get diagnostics inserted_count = row_count;
  if not exists (select 1 from public.customers c where c.organization_id = p_organization_id and c.id = p_customer_id) then
    raise exception using errcode = 'P0002', message = 'Customer is unavailable';
  end if;
  return inserted_count;
end;
$$;
revoke all on function public.link_customer_to_branch(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.link_customer_to_branch(uuid, uuid, uuid) to authenticated;

create or replace function public.update_customer_for_branch(
  p_organization_id uuid,
  p_branch_id uuid,
  p_customer_id uuid,
  p_display_name text,
  p_email text,
  p_phone text,
  p_status text,
  p_preferred_contact_channel text,
  p_preferred_staff_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := auth.uid();
begin
  if caller_id is null then
    raise exception using errcode = '28000', message = 'Authentication required';
  end if;
  if not private.has_org_role(p_organization_id, array['organization_owner', 'organization_admin', 'branch_manager', 'receptionist'])
     or not private.has_branch_access(p_organization_id, p_branch_id)
     or not exists (
       select 1 from public.customer_branch_profiles cp
       where cp.organization_id = p_organization_id and cp.branch_id = p_branch_id and cp.customer_id = p_customer_id
     ) then
    raise exception using errcode = '42501', message = 'Customer is unavailable in this branch';
  end if;
  update public.customers c
  set display_name = btrim(p_display_name), email = p_email, phone = p_phone, status = p_status
  where c.organization_id = p_organization_id and c.id = p_customer_id;
  if private.has_org_role(p_organization_id, array['organization_owner', 'organization_admin', 'branch_manager']) then
    update public.customer_branch_profiles cp
    set preferred_contact_channel = p_preferred_contact_channel,
        preferred_staff_id = p_preferred_staff_id
    where cp.organization_id = p_organization_id and cp.branch_id = p_branch_id and cp.customer_id = p_customer_id;
  else
    update public.customer_branch_profiles cp
    set preferred_contact_channel = p_preferred_contact_channel
    where cp.organization_id = p_organization_id and cp.branch_id = p_branch_id and cp.customer_id = p_customer_id;
  end if;
exception when unique_violation then
  raise exception using errcode = '23505', message = 'Customer contact details are already registered in this organization';
end;
$$;
revoke all on function public.update_customer_for_branch(uuid, uuid, uuid, text, text, text, text, text, uuid) from public, anon, authenticated;
grant execute on function public.update_customer_for_branch(uuid, uuid, uuid, text, text, text, text, text, uuid) to authenticated;

create or replace function public.search_customers(
  p_organization_id uuid,
  p_branch_id uuid,
  p_query text,
  p_status text
)
returns table (
  customer_id uuid,
  display_name text,
  phone text,
  email text,
  status text,
  created_at timestamptz,
  preferred_staff_id uuid,
  preferred_contact_channel text
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  search_term text := lower(btrim(coalesce(p_query, '')));
  escaped_term text;
  normalized_phone_term text;
begin
  if length(search_term) > 120 or p_status not in ('all', 'active', 'inactive') then
    raise exception using errcode = '22023', message = 'Invalid customer search';
  end if;
  escaped_term := replace(replace(replace(search_term, '!', '!!'), '%', '!%'), '_', '!_') || '%';
  normalized_phone_term := (case when left(btrim(coalesce(p_query, '')), 1) = '+' then '+' else '' end)
    || regexp_replace(coalesce(p_query, ''), '[^0-9]', '', 'g');
  return query
  select c.id, c.display_name, c.phone, c.email, c.status, c.created_at,
    cp.preferred_staff_id, cp.preferred_contact_channel
  from public.customer_branch_profiles cp
  join public.customers c on c.organization_id = cp.organization_id and c.id = cp.customer_id
  where cp.organization_id = p_organization_id and cp.branch_id = p_branch_id
    and (p_status = 'all' or c.status = p_status)
    and (
      search_term = ''
      or c.normalized_name like escaped_term escape '!'
      or c.normalized_email like escaped_term escape '!'
      or (normalized_phone_term <> '' and c.normalized_phone like normalized_phone_term || '%')
    )
  order by c.normalized_name, c.id
  limit 50;
end;
$$;
revoke all on function public.search_customers(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.search_customers(uuid, uuid, text, text) to authenticated;

create or replace function public.record_customer_access(
  p_organization_id uuid,
  p_branch_id uuid,
  p_customer_ids uuid[],
  p_access_type text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := auth.uid();
begin
  if caller_id is null then
    raise exception using errcode = '28000', message = 'Authentication required';
  end if;
  if p_access_type not in ('search', 'view', 'duplicate_check')
     or coalesce(cardinality(p_customer_ids), 0) not between 1 and 50
     or (select count(distinct id) from unnest(p_customer_ids) as requested(id)) <> cardinality(p_customer_ids)
     or (p_access_type = 'view' and cardinality(p_customer_ids) <> 1)
     or not private.has_org_role(p_organization_id, array['organization_owner', 'organization_admin', 'branch_manager', 'receptionist'])
     or not private.has_branch_access(p_organization_id, p_branch_id)
     or not exists (
       select 1 from public.branches b
       where b.organization_id = p_organization_id and b.id = p_branch_id and b.status = 'active'
     ) then
    raise exception using errcode = '42501', message = 'Customer access audit is not available';
  end if;
  if exists (
    select 1 from unnest(p_customer_ids) as requested(id)
    where not exists (
      select 1 from public.customer_branch_profiles cp
      where cp.organization_id = p_organization_id and cp.branch_id = p_branch_id and cp.customer_id = requested.id
    )
  ) then
    raise exception using errcode = '42501', message = 'Customer access audit is not available';
  end if;
  insert into public.audit_logs (
    organization_id, branch_id, actor_auth_user_id, event_name, entity_type, entity_id, details
  )
  select p_organization_id, p_branch_id, caller_id, 'customer.access.' || p_access_type,
    'customers', requested.id, jsonb_build_object('access_type', p_access_type)
  from unnest(p_customer_ids) as requested(id);
end;
$$;
revoke all on function public.record_customer_access(uuid, uuid, uuid[], text) from public, anon, authenticated;
grant execute on function public.record_customer_access(uuid, uuid, uuid[], text) to authenticated;

insert into public.role_capabilities(role, capability) values
  ('organization_owner', 'customer.read'), ('organization_owner', 'customer.manage'),
  ('organization_owner', 'customer.note.manage'), ('organization_owner', 'customer.consent.manage'),
  ('organization_admin', 'customer.read'), ('organization_admin', 'customer.manage'),
  ('organization_admin', 'customer.note.manage'), ('organization_admin', 'customer.consent.manage'),
  ('branch_manager', 'customer.read'), ('branch_manager', 'customer.manage'),
  ('branch_manager', 'customer.note.manage'), ('branch_manager', 'customer.consent.manage'),
  ('receptionist', 'customer.read'), ('receptionist', 'customer.manage'),
  ('receptionist', 'customer.note.manage'), ('receptionist', 'customer.consent.manage')
on conflict (role, capability) do nothing;

commit;
