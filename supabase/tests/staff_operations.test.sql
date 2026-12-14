begin;
select plan(33);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('61000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'staff-owner-a@example.test', '', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('62000000-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'staff-owner-b@example.test', '', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('63000000-0000-4000-8000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'staff-manager-a@example.test', '', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('64000000-0000-4000-8000-000000000004', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'staff-reception-a@example.test', '', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('65000000-0000-4000-8000-000000000005', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'staff-stylist-a@example.test', '', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now());
insert into public.user_profiles (id, auth_user_id, display_name) values
  ('61100000-0000-4000-8000-000000000001', '61000000-0000-4000-8000-000000000001', 'Staff Owner A'),
  ('62200000-0000-4000-8000-000000000002', '62000000-0000-4000-8000-000000000002', 'Staff Owner B'),
  ('63300000-0000-4000-8000-000000000003', '63000000-0000-4000-8000-000000000003', 'Staff Manager A'),
  ('64400000-0000-4000-8000-000000000004', '64000000-0000-4000-8000-000000000004', 'Staff Reception A'),
  ('65500000-0000-4000-8000-000000000005', '65000000-0000-4000-8000-000000000005', 'Staff Stylist A');
insert into public.organizations (id, display_name, status, created_by) values
  ('a6100000-0000-4000-8000-000000000001', 'Staff Tenant A', 'active', '61000000-0000-4000-8000-000000000001'),
  ('b6200000-0000-4000-8000-000000000002', 'Staff Tenant B', 'active', '62000000-0000-4000-8000-000000000002');
insert into public.organization_memberships (id, organization_id, user_profile_id, role) values
  ('a6110000-0000-4000-8000-000000000001', 'a6100000-0000-4000-8000-000000000001', '61100000-0000-4000-8000-000000000001', 'organization_owner'),
  ('b6220000-0000-4000-8000-000000000002', 'b6200000-0000-4000-8000-000000000002', '62200000-0000-4000-8000-000000000002', 'organization_owner'),
  ('a6330000-0000-4000-8000-000000000003', 'a6100000-0000-4000-8000-000000000001', '63300000-0000-4000-8000-000000000003', 'branch_manager'),
  ('a6440000-0000-4000-8000-000000000004', 'a6100000-0000-4000-8000-000000000001', '64400000-0000-4000-8000-000000000004', 'receptionist'),
  ('a6550000-0000-4000-8000-000000000005', 'a6100000-0000-4000-8000-000000000001', '65500000-0000-4000-8000-000000000005', 'stylist_therapist');
insert into public.branches (id, organization_id, name, code, time_zone, status) values
  ('a6120000-0000-4000-8000-000000000001', 'a6100000-0000-4000-8000-000000000001', 'Staff A Central', 'STAFF-A1', 'Asia/Kolkata', 'active'),
  ('a6130000-0000-4000-8000-000000000002', 'a6100000-0000-4000-8000-000000000001', 'Staff A North', 'STAFF-A2', 'Asia/Kolkata', 'active'),
  ('b6230000-0000-4000-8000-000000000002', 'b6200000-0000-4000-8000-000000000002', 'Staff B Central', 'STAFF-B1', 'Asia/Kolkata', 'active');
insert into public.membership_branches (organization_id, membership_id, branch_id) values
  ('a6100000-0000-4000-8000-000000000001', 'a6330000-0000-4000-8000-000000000003', 'a6120000-0000-4000-8000-000000000001'),
  ('a6100000-0000-4000-8000-000000000001', 'a6550000-0000-4000-8000-000000000005', 'a6120000-0000-4000-8000-000000000001');
insert into public.branch_business_hours (organization_id, branch_id, day_of_week, is_closed, opens_at, closes_at)
select 'a6100000-0000-4000-8000-000000000001', 'a6120000-0000-4000-8000-000000000001', day,
  day = 0, case when day = 0 then null else '09:00'::time end, case when day = 0 then null else '20:00'::time end
from generate_series(0, 6) as day;

select set_config('request.jwt.claims', '{"sub":"61000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
insert into public.staff_profiles (id, organization_id, user_profile_id, display_name, job_title, email, phone) values
  ('a6150000-0000-4000-8000-000000000002', 'a6100000-0000-4000-8000-000000000001', '65500000-0000-4000-8000-000000000005', 'Linked Stylist', 'Stylist', 'linked@example.test', '+91 98765 43210');
insert into public.staff_branch_assignments (organization_id, branch_id, staff_id, active_from)
select 'a6100000-0000-4000-8000-000000000001', 'a6120000-0000-4000-8000-000000000001', 'a6150000-0000-4000-8000-000000000002', (now() at time zone 'Asia/Kolkata')::date;
insert into public.service_categories (id, organization_id, name)
values ('a6140000-0000-4000-8000-000000000001', 'a6100000-0000-4000-8000-000000000001', 'Hair');

set local role authenticated;
select set_config('salonos.staff_member', public.create_staff_member_for_branch(
  'a6100000-0000-4000-8000-000000000001', 'a6120000-0000-4000-8000-000000000001',
  'Avery Stylist', 'Senior Stylist', ' Avery@Example.test ', '+91 98765 40000')::text, true);
select isnt(current_setting('salonos.staff_member'), '', 'owner creates a staff profile and branch assignment atomically');
select is((select email from public.staff_profiles where id = current_setting('salonos.staff_member')::uuid), 'avery@example.test', 'employee email is normalized at the database boundary');
select is((select count(*)::integer from public.staff_branch_assignments where staff_id = current_setting('salonos.staff_member')::uuid and branch_id = 'a6120000-0000-4000-8000-000000000001'), 1, 'new staff member is assigned to the active branch');
select is((select details ? 'email' from public.audit_logs where entity_type = 'staff_profiles' and entity_id = current_setting('salonos.staff_member')::uuid limit 1), false, 'staff contact information is excluded from audit details');
select is(public.save_staff_branch_assignments('a6100000-0000-4000-8000-000000000001', current_setting('salonos.staff_member')::uuid, array['a6120000-0000-4000-8000-000000000001'::uuid, 'a6130000-0000-4000-8000-000000000002'::uuid]), 2, 'owner assigns staff to two branches');
select is((select count(*)::integer from public.staff_branch_assignments where staff_id = current_setting('salonos.staff_member')::uuid and active_until is null), 2, 'both selected branch assignments remain active');

select is(public.save_staff_weekly_schedule(
  'a6100000-0000-4000-8000-000000000001', 'a6120000-0000-4000-8000-000000000001', current_setting('salonos.staff_member')::uuid,
  '[{"day_of_week":0,"is_day_off":true,"opens_at":null,"closes_at":null,"breaks":[]},{"day_of_week":1,"is_day_off":false,"opens_at":"09:00","closes_at":"18:00","breaks":[{"starts_at":"13:00","ends_at":"13:30"}]},{"day_of_week":2,"is_day_off":false,"opens_at":"09:00","closes_at":"18:00","breaks":[]},{"day_of_week":3,"is_day_off":false,"opens_at":"09:00","closes_at":"18:00","breaks":[]},{"day_of_week":4,"is_day_off":false,"opens_at":"09:00","closes_at":"18:00","breaks":[]},{"day_of_week":5,"is_day_off":false,"opens_at":"09:00","closes_at":"18:00","breaks":[]},{"day_of_week":6,"is_day_off":false,"opens_at":"09:00","closes_at":"18:00","breaks":[]}]'::jsonb), 7, 'owner saves seven weekly schedules in one transaction');
select is((select count(*)::integer from public.staff_schedule_rules where staff_id = current_setting('salonos.staff_member')::uuid and branch_id = 'a6120000-0000-4000-8000-000000000001'), 7, 'all seven weekday rules persist');
select is((select jsonb_array_length(breaks)::integer from public.staff_schedule_rules where staff_id = current_setting('salonos.staff_member')::uuid and day_of_week = 1), 1, 'break intervals persist with the weekly rule');
select throws_ok($$select public.save_staff_weekly_schedule('a6100000-0000-4000-8000-000000000001', 'a6120000-0000-4000-8000-000000000001', current_setting('salonos.staff_member')::uuid, '[{"day_of_week":0,"is_day_off":true,"opens_at":null,"closes_at":null,"breaks":[]},{"day_of_week":1,"is_day_off":false,"opens_at":"09:00","closes_at":"20:30","breaks":[]},{"day_of_week":2,"is_day_off":false,"opens_at":"09:00","closes_at":"18:00","breaks":[]},{"day_of_week":3,"is_day_off":false,"opens_at":"09:00","closes_at":"18:00","breaks":[]},{"day_of_week":4,"is_day_off":false,"opens_at":"09:00","closes_at":"18:00","breaks":[]},{"day_of_week":5,"is_day_off":false,"opens_at":"09:00","closes_at":"18:00","breaks":[]},{"day_of_week":6,"is_day_off":false,"opens_at":"09:00","closes_at":"18:00","breaks":[]}]'::jsonb)$$, '23514', null, 'staff hours cannot extend beyond branch operating hours');
select throws_ok($$select public.save_staff_weekly_schedule('a6100000-0000-4000-8000-000000000001', 'a6120000-0000-4000-8000-000000000001', current_setting('salonos.staff_member')::uuid, '[{"day_of_week":0,"is_day_off":true,"opens_at":null,"closes_at":null,"breaks":[]},{"day_of_week":1,"is_day_off":false,"opens_at":"09:00","closes_at":"18:00","breaks":[{"starts_at":"12:00","ends_at":"13:00"},{"starts_at":"12:30","ends_at":"13:30"}]},{"day_of_week":2,"is_day_off":false,"opens_at":"09:00","closes_at":"18:00","breaks":[]},{"day_of_week":3,"is_day_off":false,"opens_at":"09:00","closes_at":"18:00","breaks":[]},{"day_of_week":4,"is_day_off":false,"opens_at":"09:00","closes_at":"18:00","breaks":[]},{"day_of_week":5,"is_day_off":false,"opens_at":"09:00","closes_at":"18:00","breaks":[]},{"day_of_week":6,"is_day_off":false,"opens_at":"09:00","closes_at":"18:00","breaks":[]}]'::jsonb)$$, '23514', null, 'overlapping breaks are rejected');
select set_config('salonos.staff_leave', public.create_staff_schedule_exception(
  'a6100000-0000-4000-8000-000000000001', 'a6120000-0000-4000-8000-000000000001', current_setting('salonos.staff_member')::uuid,
  'leave', '2026-12-10', '2026-12-11', true, null, null, 'Annual leave')::text, true);
select isnt(current_setting('salonos.staff_leave'), '', 'owner records all-day leave');
select is((select is_all_day from public.staff_schedule_exceptions where id = current_setting('salonos.staff_leave')::uuid), true, 'all-day leave is explicitly recorded');
select is((select starts_at at time zone 'Asia/Kolkata' from public.staff_schedule_exceptions where id = current_setting('salonos.staff_leave')::uuid), '2026-12-10 00:00:00'::timestamp, 'leave timestamps use the branch local time zone');
select throws_ok($$select public.create_staff_schedule_exception('a6100000-0000-4000-8000-000000000001', 'a6120000-0000-4000-8000-000000000001', current_setting('salonos.staff_member')::uuid, 'leave', '2026-12-10', '2026-12-10', true, null, null, '')$$, '23514', null, 'overlapping active leave is rejected');

select set_config('salonos.staff_service', public.create_service_with_branch('a6100000-0000-4000-8000-000000000001', 'a6120000-0000-4000-8000-000000000001', 'a6140000-0000-4000-8000-000000000001', 'Staff service', '', 30, 500, 'INR', 0, 'active')::text, true);
select is(public.set_service_staff_eligibility('a6100000-0000-4000-8000-000000000001', 'a6120000-0000-4000-8000-000000000001', current_setting('salonos.staff_service')::uuid, array[current_setting('salonos.staff_member')::uuid]), 1, 'active staff can be made service-eligible');
select is(public.save_staff_weekly_schedule(
  'a6100000-0000-4000-8000-000000000001', 'a6120000-0000-4000-8000-000000000001', 'a6150000-0000-4000-8000-000000000002',
  '[{"day_of_week":0,"is_day_off":true,"opens_at":null,"closes_at":null,"breaks":[]},{"day_of_week":1,"is_day_off":false,"opens_at":"09:00","closes_at":"18:00","breaks":[]},{"day_of_week":2,"is_day_off":false,"opens_at":"09:00","closes_at":"18:00","breaks":[]},{"day_of_week":3,"is_day_off":false,"opens_at":"09:00","closes_at":"18:00","breaks":[]},{"day_of_week":4,"is_day_off":false,"opens_at":"09:00","closes_at":"18:00","breaks":[]},{"day_of_week":5,"is_day_off":false,"opens_at":"09:00","closes_at":"18:00","breaks":[]},{"day_of_week":6,"is_day_off":false,"opens_at":"09:00","closes_at":"18:00","breaks":[]}]'::jsonb), 7, 'owner configures the linked stylist weekly schedule');
select set_config('salonos.staff_leave_own', public.create_staff_schedule_exception(
  'a6100000-0000-4000-8000-000000000001', 'a6120000-0000-4000-8000-000000000001', 'a6150000-0000-4000-8000-000000000002',
  'leave', '2026-12-20', '2026-12-20', true, null, null, '')::text, true);

select set_config('request.jwt.claims', '{"sub":"63000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select is((select count(*)::integer from public.staff_profiles where organization_id = 'a6100000-0000-4000-8000-000000000001'), 2, 'branch manager sees staff assigned to the permitted branch');
select is((select count(*)::integer from public.staff_branch_assignments where branch_id = 'a6130000-0000-4000-8000-000000000002'), 0, 'branch manager cannot see another branch assignment');
select is((select count(*)::integer from public.staff_schedule_rules where branch_id = 'a6120000-0000-4000-8000-000000000001'), 14, 'branch manager sees schedule rules for the assigned branch');
select is((select count(*)::integer from public.staff_schedule_rules where branch_id = 'a6130000-0000-4000-8000-000000000002'), 0, 'branch manager cannot see schedules for another branch');
select throws_ok($$insert into public.staff_schedule_rules (organization_id, branch_id, staff_id, day_of_week, is_day_off, breaks) values ('a6100000-0000-4000-8000-000000000001', 'a6130000-0000-4000-8000-000000000002', current_setting('salonos.staff_member')::uuid, 0, true, '[]'::jsonb)$$, '42501', null, 'branch manager cannot write a schedule for an unassigned branch');
with changed as (update public.staff_profiles set phone = '+91 90000 00000' where id = current_setting('salonos.staff_member')::uuid returning id)
select is((select count(*)::integer from changed), 0, 'branch manager cannot edit organization-wide employee contact details');

select set_config('request.jwt.claims', '{"sub":"64000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
select is((select count(*)::integer from public.staff_profiles where organization_id = 'a6100000-0000-4000-8000-000000000001'), 0, 'receptionist cannot enumerate staff profiles');
select throws_ok($$select public.create_staff_member_for_branch('a6100000-0000-4000-8000-000000000001', 'a6120000-0000-4000-8000-000000000001', 'Unauthorized staff', '', null, null)$$, '42501', null, 'receptionist cannot create a staff profile');

select set_config('request.jwt.claims', '{"sub":"61000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select throws_ok($$select public.create_staff_member_for_branch('b6200000-0000-4000-8000-000000000002', 'b6230000-0000-4000-8000-000000000002', 'Injected staff', '', null, null)$$, '42501', null, 'owner A cannot create staff in tenant B');
select set_config('request.jwt.claims', '{"sub":"62000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select set_config('salonos.staff_member_b', public.create_staff_member_for_branch('b6200000-0000-4000-8000-000000000002', 'b6230000-0000-4000-8000-000000000002', 'Tenant B Stylist', 'Stylist', null, null)::text, true);
select isnt(current_setting('salonos.staff_member_b'), '', 'owner B creates a separate tenant staff profile');
select set_config('request.jwt.claims', '{"sub":"61000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select is((select count(*)::integer from public.staff_profiles where organization_id = 'b6200000-0000-4000-8000-000000000002'), 0, 'owner A cannot read tenant B staff');

select set_config('request.jwt.claims', '{"sub":"65000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
select is((select count(*)::integer from public.staff_profiles where organization_id = 'a6100000-0000-4000-8000-000000000001'), 1, 'stylist sees only the linked staff profile');
select is((select count(*)::integer from public.staff_schedule_rules where branch_id = 'a6120000-0000-4000-8000-000000000001'), 7, 'stylist can read only the linked profile weekly schedule');
select is((select count(*)::integer from public.staff_schedule_exceptions where staff_id = 'a6150000-0000-4000-8000-000000000002'), 1, 'stylist can read only the linked profile leave records');

select set_config('request.jwt.claims', '{"sub":"61000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
update public.staff_profiles set status = 'inactive' where id = current_setting('salonos.staff_member')::uuid;
select is((select status from public.staff_service_eligibility where staff_id = current_setting('salonos.staff_member')::uuid and service_id = current_setting('salonos.staff_service')::uuid), 'inactive', 'deactivating staff disables service eligibility');
select throws_ok($$select public.save_staff_weekly_schedule('a6100000-0000-4000-8000-000000000001', 'a6120000-0000-4000-8000-000000000001', current_setting('salonos.staff_member')::uuid, '[{"day_of_week":0,"is_day_off":true,"opens_at":null,"closes_at":null,"breaks":[]},{"day_of_week":1,"is_day_off":false,"opens_at":"09:00","closes_at":"18:00","breaks":[]},{"day_of_week":2,"is_day_off":false,"opens_at":"09:00","closes_at":"18:00","breaks":[]},{"day_of_week":3,"is_day_off":false,"opens_at":"09:00","closes_at":"18:00","breaks":[]},{"day_of_week":4,"is_day_off":false,"opens_at":"09:00","closes_at":"18:00","breaks":[]},{"day_of_week":5,"is_day_off":false,"opens_at":"09:00","closes_at":"18:00","breaks":[]},{"day_of_week":6,"is_day_off":false,"opens_at":"09:00","closes_at":"18:00","breaks":[]}]'::jsonb)$$, '23514', null, 'inactive staff cannot be assigned a new weekly schedule');

select * from finish();
rollback;
