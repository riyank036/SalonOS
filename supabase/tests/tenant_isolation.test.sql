begin;
select plan(22);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('10000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'tenant-a@example.test', '', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('20000000-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'tenant-b@example.test', '', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('30000000-0000-4000-8000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'tenant-c@example.test', '', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('40000000-0000-4000-8000-000000000004', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'tenant-manager@example.test', '', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now());

insert into public.user_profiles (id, auth_user_id, display_name) values
  ('11000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'Owner A'),
  ('22000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000002', 'Owner B'),
  ('44000000-0000-4000-8000-000000000004', '40000000-0000-4000-8000-000000000004', 'Manager A');

insert into public.organizations (id, display_name, status, created_by) values
  ('a0000000-0000-4000-8000-000000000001', 'Tenant A', 'active', '10000000-0000-4000-8000-000000000001'),
  ('b0000000-0000-4000-8000-000000000002', 'Tenant B', 'active', '20000000-0000-4000-8000-000000000002');
insert into public.organization_memberships (id, organization_id, user_profile_id, role) values
  ('a1000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', '11000000-0000-4000-8000-000000000001', 'organization_owner'),
  ('b1000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000002', '22000000-0000-4000-8000-000000000002', 'organization_owner'),
  ('a4000000-0000-4000-8000-000000000004', 'a0000000-0000-4000-8000-000000000001', '44000000-0000-4000-8000-000000000004', 'branch_manager');
insert into public.branches (id, organization_id, name, code, time_zone, status) values
  ('a2000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'A Central', 'CENTRAL', 'Asia/Kolkata', 'active'),
  ('a3000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000001', 'A North', 'NORTH', 'Asia/Kolkata', 'active'),
  ('b2000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000002', 'B Central', 'CENTRAL', 'Asia/Kolkata', 'active');
insert into public.membership_branches (organization_id, membership_id, branch_id) values
  ('a0000000-0000-4000-8000-000000000001', 'a4000000-0000-4000-8000-000000000004', 'a2000000-0000-4000-8000-000000000001');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"10000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select is((select count(*)::integer from public.organizations), 1, 'owner A sees only organization A');
select is((select count(*)::integer from public.branches where organization_id = 'a0000000-0000-4000-8000-000000000001'), 2, 'owner A sees both branches in organization A');
select is((select count(*)::integer from public.branches where organization_id = 'b0000000-0000-4000-8000-000000000002'), 0, 'owner A cannot read organization B branches');
select throws_ok($$insert into public.service_categories(organization_id, name) values ('b0000000-0000-4000-8000-000000000002', 'Injected')$$, '42501', null, 'owner A cannot insert a category into organization B');
select throws_ok($$insert into public.organization_memberships(organization_id, user_profile_id, role) values ('b0000000-0000-4000-8000-000000000002', '11000000-0000-4000-8000-000000000001', 'organization_admin')$$, '42501', null, 'tenant users cannot directly grant memberships');
with changed as (update public.organizations set legal_name = 'forged' where id = 'b0000000-0000-4000-8000-000000000002' returning id)
select is((select count(*)::integer from changed), 0, 'tenant A cannot update tenant B by changing an ID');
select throws_ok($$select public.save_initial_branch('b0000000-0000-4000-8000-000000000002', 'Injected', 'INJECTED', 'Asia/Kolkata', null, null, null, null, null, null)$$, '42501', null, 'owner A cannot call a setup function for tenant B');

select set_config('request.jwt.claims', '{"sub":"20000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select is((select count(*)::integer from public.organizations), 1, 'owner B sees only organization B');
select is((select count(*)::integer from public.branches where organization_id = 'a0000000-0000-4000-8000-000000000001'), 0, 'owner B cannot read organization A branches');

select set_config('request.jwt.claims', '{"sub":"40000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
select is((select count(*)::integer from public.branches where organization_id = 'a0000000-0000-4000-8000-000000000001'), 1, 'branch manager sees only the explicitly assigned branch');
select throws_ok($$insert into public.service_categories(organization_id, name) values ('a0000000-0000-4000-8000-000000000001', 'Manager Cannot Add')$$, '42501', null, 'branch manager cannot change organization-wide service categories');
select throws_ok($$insert into public.branch_business_hours(organization_id, branch_id, day_of_week, is_closed) values ('a0000000-0000-4000-8000-000000000001', 'a3000000-0000-4000-8000-000000000003', 0, true)$$, '42501', null, 'branch manager cannot write hours for an unassigned branch');

select set_config('request.jwt.claims', '{"sub":"30000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select set_config('salonos.test_organization', (select organization_id::text from public.start_organization_onboarding('Owner C', 'Tenant C')), true);
select is((select organization_id::text from public.start_organization_onboarding('Owner C', 'Ignored retry')), current_setting('salonos.test_organization'), 'retry resumes the existing organization');
select is((select count(*)::integer from public.organizations where created_by = '30000000-0000-4000-8000-000000000003'), 1, 'repeated onboarding start creates no duplicate organization');
select is((select count(*)::integer from public.organization_memberships where organization_id = current_setting('salonos.test_organization')::uuid), 1, 'organization retry creates only one owner membership');
select set_config('salonos.test_branch', public.save_initial_branch(current_setting('salonos.test_organization')::uuid, 'C Central', 'CENTRAL', 'Asia/Kolkata', null, null, 'Ahmedabad', 'Gujarat', null, null)::text, true);
select is(public.save_initial_branch(current_setting('salonos.test_organization')::uuid, 'C Central Updated', 'CENTRAL', 'Asia/Kolkata', null, null, 'Ahmedabad', 'Gujarat', null, null)::text, current_setting('salonos.test_branch'), 'branch retry updates the linked first branch instead of duplicating it');
select public.save_onboarding_business_hours(current_setting('salonos.test_organization')::uuid, current_setting('salonos.test_branch')::uuid, '[{"day":0,"closed":true,"opensAt":null,"closesAt":null},{"day":1,"closed":false,"opensAt":"09:00","closesAt":"20:00"},{"day":2,"closed":false,"opensAt":"09:00","closesAt":"20:00"},{"day":3,"closed":false,"opensAt":"09:00","closesAt":"20:00"},{"day":4,"closed":false,"opensAt":"09:00","closesAt":"20:00"},{"day":5,"closed":false,"opensAt":"09:00","closesAt":"20:00"},{"day":6,"closed":false,"opensAt":"09:00","closesAt":"20:00"}]'::jsonb);
select is((select count(*)::integer from public.branch_business_hours where organization_id = current_setting('salonos.test_organization')::uuid), 7, 'weekly hours save all seven weekdays atomically');
select is(public.save_onboarding_categories(current_setting('salonos.test_organization')::uuid, array['Hair', 'Skin']), 2, 'service categories are inserted once');
select is(public.save_onboarding_categories(current_setting('salonos.test_organization')::uuid, array['hair', 'Skin']), 0, 'repeated category submission is idempotent');
select public.complete_organization_onboarding(current_setting('salonos.test_organization')::uuid);
select is((select status from public.organizations where id = current_setting('salonos.test_organization')::uuid), 'active', 'completed onboarding activates its organization');
select is((select status from public.branches where id = current_setting('salonos.test_branch')::uuid), 'active', 'completed onboarding activates its first branch');
select is((select count(*)::integer from public.organization_onboarding where status = 'completed' and organization_id = current_setting('salonos.test_organization')::uuid), 1, 'completed setup is recorded exactly once');

select * from finish();
rollback;
