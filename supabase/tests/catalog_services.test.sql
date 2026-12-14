begin;
select plan(25);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('51000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'catalog-owner-a@example.test', '', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('52000000-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'catalog-owner-b@example.test', '', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('53000000-0000-4000-8000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'catalog-manager-a@example.test', '', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('54000000-0000-4000-8000-000000000004', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'catalog-reception-a@example.test', '', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now());

insert into public.user_profiles (id, auth_user_id, display_name) values
  ('51100000-0000-4000-8000-000000000001', '51000000-0000-4000-8000-000000000001', 'Catalog Owner A'),
  ('52200000-0000-4000-8000-000000000002', '52000000-0000-4000-8000-000000000002', 'Catalog Owner B'),
  ('53300000-0000-4000-8000-000000000003', '53000000-0000-4000-8000-000000000003', 'Catalog Manager A'),
  ('54400000-0000-4000-8000-000000000004', '54000000-0000-4000-8000-000000000004', 'Catalog Reception A');

insert into public.organizations (id, display_name, status, created_by) values
  ('a5100000-0000-4000-8000-000000000001', 'Catalog Tenant A', 'active', '51000000-0000-4000-8000-000000000001'),
  ('b5200000-0000-4000-8000-000000000002', 'Catalog Tenant B', 'active', '52000000-0000-4000-8000-000000000002');
insert into public.organization_memberships (id, organization_id, user_profile_id, role) values
  ('a5110000-0000-4000-8000-000000000001', 'a5100000-0000-4000-8000-000000000001', '51100000-0000-4000-8000-000000000001', 'organization_owner'),
  ('b5220000-0000-4000-8000-000000000002', 'b5200000-0000-4000-8000-000000000002', '52200000-0000-4000-8000-000000000002', 'organization_owner'),
  ('a5330000-0000-4000-8000-000000000003', 'a5100000-0000-4000-8000-000000000001', '53300000-0000-4000-8000-000000000003', 'branch_manager'),
  ('a5440000-0000-4000-8000-000000000004', 'a5100000-0000-4000-8000-000000000001', '54400000-0000-4000-8000-000000000004', 'receptionist');
insert into public.branches (id, organization_id, name, code, time_zone, status) values
  ('a5120000-0000-4000-8000-000000000001', 'a5100000-0000-4000-8000-000000000001', 'Catalog A Central', 'CAT-A1', 'Asia/Kolkata', 'active'),
  ('a5130000-0000-4000-8000-000000000002', 'a5100000-0000-4000-8000-000000000001', 'Catalog A North', 'CAT-A2', 'Asia/Kolkata', 'active'),
  ('b5230000-0000-4000-8000-000000000002', 'b5200000-0000-4000-8000-000000000002', 'Catalog B Central', 'CAT-B1', 'Asia/Kolkata', 'active');
insert into public.membership_branches (organization_id, membership_id, branch_id) values
  ('a5100000-0000-4000-8000-000000000001', 'a5330000-0000-4000-8000-000000000003', 'a5120000-0000-4000-8000-000000000001');
select set_config('request.jwt.claims', '{"sub":"51000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
insert into public.service_categories (id, organization_id, name) values
  ('a5140000-0000-4000-8000-000000000001', 'a5100000-0000-4000-8000-000000000001', 'Hair'),
  ('b5240000-0000-4000-8000-000000000002', 'b5200000-0000-4000-8000-000000000002', 'Skin');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"51000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select is((select count(*)::integer from public.audit_logs where organization_id = 'a5100000-0000-4000-8000-000000000001' and actor_auth_user_id = '51000000-0000-4000-8000-000000000001' and event_name = 'service.categories.insert'), 1, 'category changes record the authenticated actor in the audit log');
select set_config('salonos.test_service_a', public.create_service_with_branch(
  'a5100000-0000-4000-8000-000000000001', 'a5120000-0000-4000-8000-000000000001', 'a5140000-0000-4000-8000-000000000001',
  'Signature cut', 'A precision haircut', 45, 1234.5000, 'INR', 10, 'active')::text, true);
select isnt(current_setting('salonos.test_service_a'), '', 'owner creates a service and enables it for the selected branch atomically');
select is((select status from public.services where id = current_setting('salonos.test_service_a')::uuid), 'active', 'service status persists');
select is((select default_price_amount from public.services where id = current_setting('salonos.test_service_a')::uuid), 1234.5000::numeric, 'service price remains exact numeric data');
select is((select is_enabled from public.branch_services where service_id = current_setting('salonos.test_service_a')::uuid and branch_id = 'a5120000-0000-4000-8000-000000000001'), true, 'branch availability is persisted');
select is((select count(*)::integer from public.audit_logs where organization_id = 'a5100000-0000-4000-8000-000000000001' and actor_auth_user_id = '51000000-0000-4000-8000-000000000001' and event_name = 'services.insert' and entity_id = current_setting('salonos.test_service_a')::uuid), 1, 'service changes record the authenticated actor and service ID');
select set_config('salonos.test_staff_a', public.create_staff_provider_for_branch('a5100000-0000-4000-8000-000000000001', 'a5120000-0000-4000-8000-000000000001', 'Avery Stylist')::text, true);
select isnt(current_setting('salonos.test_staff_a'), '', 'owner creates a provider with a branch assignment');
select is(public.set_service_staff_eligibility('a5100000-0000-4000-8000-000000000001', 'a5120000-0000-4000-8000-000000000001', current_setting('salonos.test_service_a')::uuid, array[current_setting('salonos.test_staff_a')::uuid]), 1, 'owner assigns one eligible provider');
select is((select status from public.staff_service_eligibility where service_id = current_setting('salonos.test_service_a')::uuid and staff_id = current_setting('salonos.test_staff_a')::uuid), 'active', 'provider eligibility is persisted');

select set_config('request.jwt.claims', '{"sub":"53000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select lives_ok($$select public.update_branch_service('a5100000-0000-4000-8000-000000000001', 'a5120000-0000-4000-8000-000000000001', current_setting('salonos.test_service_a')::uuid, true, 1500.00, 60)$$, 'branch manager can configure availability and overrides at an assigned branch');
select is((select count(*)::integer from public.branch_services where organization_id = 'a5100000-0000-4000-8000-000000000001'), 1, 'branch manager can see only assigned branch availability');
select throws_ok($$select public.update_branch_service('a5100000-0000-4000-8000-000000000001', 'a5130000-0000-4000-8000-000000000002', current_setting('salonos.test_service_a')::uuid, true, null, null)$$, '42501', null, 'branch manager cannot configure an unassigned branch');
select throws_ok($$select public.create_service_with_branch('a5100000-0000-4000-8000-000000000001', 'a5120000-0000-4000-8000-000000000001', 'a5140000-0000-4000-8000-000000000001', 'Manager service', '', 30, 500, 'INR', 0, 'active')$$, '42501', null, 'branch manager cannot create organization-wide services');

select set_config('request.jwt.claims', '{"sub":"51000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select throws_ok($$select public.create_service_with_branch('b5200000-0000-4000-8000-000000000002', 'b5230000-0000-4000-8000-000000000002', 'b5240000-0000-4000-8000-000000000002', 'Injected service', '', 30, 500, 'INR', 0, 'active')$$, '42501', null, 'owner A cannot create a service in organization B');
select is((select count(*)::integer from public.services where organization_id = 'b5200000-0000-4000-8000-000000000002'), 0, 'owner A cannot read organization B services');

select set_config('request.jwt.claims', '{"sub":"52000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select set_config('salonos.test_service_b', public.create_service_with_branch('b5200000-0000-4000-8000-000000000002', 'b5230000-0000-4000-8000-000000000002', 'b5240000-0000-4000-8000-000000000002', 'Tenant B service', '', 30, 500, 'INR', 0, 'active')::text, true);
select isnt(current_setting('salonos.test_service_b'), '', 'owner B can manage a separate organization catalogue');
select set_config('request.jwt.claims', '{"sub":"51000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select is((select count(*)::integer from public.services where organization_id = 'b5200000-0000-4000-8000-000000000002'), 0, 'owner A cannot read a real service from organization B');

select set_config('request.jwt.claims', '{"sub":"54000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
select throws_ok($$select public.update_branch_service('a5100000-0000-4000-8000-000000000001', 'a5120000-0000-4000-8000-000000000001', current_setting('salonos.test_service_a')::uuid, false, null, null)$$, '42501', null, 'receptionist cannot change branch service settings');
select throws_ok($$select public.create_staff_provider_for_branch('a5100000-0000-4000-8000-000000000001', 'a5120000-0000-4000-8000-000000000001', 'Unauthorized provider')$$, '42501', null, 'receptionist cannot create staff profiles');

select set_config('request.jwt.claims', '{"sub":"51000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select throws_ok($$select public.create_service_with_branch('a5100000-0000-4000-8000-000000000001', 'a5120000-0000-4000-8000-000000000001', 'a5140000-0000-4000-8000-000000000001', 'Bad price', '', 30, -1, 'INR', 0, 'active')$$, '23514', null, 'negative prices are rejected by database constraints');
select throws_ok($$select public.create_service_with_branch('a5100000-0000-4000-8000-000000000001', 'a5120000-0000-4000-8000-000000000001', 'a5140000-0000-4000-8000-000000000001', 'Bad duration', '', 0, 1, 'INR', 0, 'active')$$, '23514', null, 'invalid durations are rejected by database constraints');
select throws_ok($$insert into public.services (organization_id, category_id, name, description, default_duration_minutes, default_price_amount, currency, buffer_minutes, status, created_by) values ('a5100000-0000-4000-8000-000000000001', 'a5140000-0000-4000-8000-000000000001', 'Forged actor', '', 30, 1, 'INR', 0, 'active', '52000000-0000-4000-8000-000000000002')$$, '42501', null, 'callers cannot forge created_by audit identity');

select lives_ok($$select public.update_branch_service('a5100000-0000-4000-8000-000000000001', 'a5120000-0000-4000-8000-000000000001', current_setting('salonos.test_service_a')::uuid, false, null, null)$$, 'disabling branch availability succeeds');
select is((select status from public.staff_service_eligibility where service_id = current_setting('salonos.test_service_a')::uuid and staff_id = current_setting('salonos.test_staff_a')::uuid), 'inactive', 'disabling a service deactivates provider eligibility');
update public.services set status = 'inactive' where id = current_setting('salonos.test_service_a')::uuid;
select throws_ok($$select public.update_branch_service('a5100000-0000-4000-8000-000000000001', 'a5120000-0000-4000-8000-000000000001', current_setting('salonos.test_service_a')::uuid, true, null, null)$$, '23514', null, 'inactive services cannot be re-enabled at a branch');

select * from finish();
rollback;
