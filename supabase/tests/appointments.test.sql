begin;
select plan(89);

select set_config('salonos.booking_monday',
  (current_date + (8 - extract(isodow from current_date)::integer))::text, true);
select set_config('request.jwt.claims', '{"sub":"81000000-0000-4000-8000-000000000001","role":"authenticated"}', true);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('81000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'schedule-owner-a@example.test', '', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('82000000-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'schedule-reception-a@example.test', '', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('83000000-0000-4000-8000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'schedule-stylist-a@example.test', '', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('84000000-0000-4000-8000-000000000004', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'schedule-manager-a@example.test', '', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('85000000-0000-4000-8000-000000000005', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'schedule-owner-b@example.test', '', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now());
insert into public.user_profiles (id, auth_user_id, display_name) values
  ('81100000-0000-4000-8000-000000000001', '81000000-0000-4000-8000-000000000001', 'Schedule Owner A'),
  ('82100000-0000-4000-8000-000000000002', '82000000-0000-4000-8000-000000000002', 'Schedule Reception A'),
  ('83100000-0000-4000-8000-000000000003', '83000000-0000-4000-8000-000000000003', 'Schedule Stylist A'),
  ('84100000-0000-4000-8000-000000000004', '84000000-0000-4000-8000-000000000004', 'Schedule Manager A'),
  ('85100000-0000-4000-8000-000000000005', '85000000-0000-4000-8000-000000000005', 'Schedule Owner B');
insert into public.organizations (id, display_name, status, created_by) values
  ('a8100000-0000-4000-8000-000000000001', 'Schedule Tenant A', 'active', '81000000-0000-4000-8000-000000000001'),
  ('b8500000-0000-4000-8000-000000000005', 'Schedule Tenant B', 'active', '85000000-0000-4000-8000-000000000005');
insert into public.organization_memberships (id, organization_id, user_profile_id, role) values
  ('a8110000-0000-4000-8000-000000000001', 'a8100000-0000-4000-8000-000000000001', '81100000-0000-4000-8000-000000000001', 'organization_owner'),
  ('a8210000-0000-4000-8000-000000000002', 'a8100000-0000-4000-8000-000000000001', '82100000-0000-4000-8000-000000000002', 'receptionist'),
  ('a8310000-0000-4000-8000-000000000003', 'a8100000-0000-4000-8000-000000000001', '83100000-0000-4000-8000-000000000003', 'stylist_therapist'),
  ('a8410000-0000-4000-8000-000000000004', 'a8100000-0000-4000-8000-000000000001', '84100000-0000-4000-8000-000000000004', 'branch_manager'),
  ('b8510000-0000-4000-8000-000000000005', 'b8500000-0000-4000-8000-000000000005', '85100000-0000-4000-8000-000000000005', 'organization_owner');
insert into public.branches (id, organization_id, name, code, time_zone, status) values
  ('a8120000-0000-4000-8000-000000000001', 'a8100000-0000-4000-8000-000000000001', 'Schedule Central', 'SCHEDA1', 'Asia/Kolkata', 'active'),
  ('a8130000-0000-4000-8000-000000000002', 'a8100000-0000-4000-8000-000000000001', 'Schedule Other', 'SCHEDA2', 'Asia/Kolkata', 'active'),
  ('b8520000-0000-4000-8000-000000000005', 'b8500000-0000-4000-8000-000000000005', 'Schedule B', 'SCHEDB1', 'Asia/Kolkata', 'active');
insert into public.membership_branches (organization_id, membership_id, branch_id) values
  ('a8100000-0000-4000-8000-000000000001', 'a8210000-0000-4000-8000-000000000002', 'a8120000-0000-4000-8000-000000000001'),
  ('a8100000-0000-4000-8000-000000000001', 'a8310000-0000-4000-8000-000000000003', 'a8120000-0000-4000-8000-000000000001'),
  ('a8100000-0000-4000-8000-000000000001', 'a8410000-0000-4000-8000-000000000004', 'a8120000-0000-4000-8000-000000000001');
insert into public.branch_business_hours (organization_id, branch_id, day_of_week, opens_at, closes_at, is_closed)
select org_id, branch_id, day, case when day = 0 then null else time '09:00' end,
  case when day = 0 then null else time '20:00' end, day = 0
from (values
  ('a8100000-0000-4000-8000-000000000001'::uuid, 'a8120000-0000-4000-8000-000000000001'::uuid),
  ('a8100000-0000-4000-8000-000000000001'::uuid, 'a8130000-0000-4000-8000-000000000002'::uuid),
  ('b8500000-0000-4000-8000-000000000005'::uuid, 'b8520000-0000-4000-8000-000000000005'::uuid)
) branches(org_id, branch_id) cross join generate_series(0, 6) day;

insert into public.service_categories (id, organization_id, name)
values ('a8140000-0000-4000-8000-000000000001', 'a8100000-0000-4000-8000-000000000001', 'Schedule services');
insert into public.services (id, organization_id, category_id, name, default_duration_minutes, default_price_amount, currency, buffer_minutes)
values
  ('a8150000-0000-4000-8000-000000000001', 'a8100000-0000-4000-8000-000000000001', 'a8140000-0000-4000-8000-000000000001', 'Cut', 45, 1000, 'INR', 10),
  ('a8150000-0000-4000-8000-000000000002', 'a8100000-0000-4000-8000-000000000001', 'a8140000-0000-4000-8000-000000000001', 'Colour', 30, 1500, 'INR', 5);
insert into public.branch_services (organization_id, branch_id, service_id, is_enabled)
values
  ('a8100000-0000-4000-8000-000000000001', 'a8120000-0000-4000-8000-000000000001', 'a8150000-0000-4000-8000-000000000001', true),
  ('a8100000-0000-4000-8000-000000000001', 'a8120000-0000-4000-8000-000000000001', 'a8150000-0000-4000-8000-000000000002', true);
insert into public.staff_profiles (id, organization_id, user_profile_id, display_name, status)
values
  ('a8160000-0000-4000-8000-000000000001', 'a8100000-0000-4000-8000-000000000001', '83100000-0000-4000-8000-000000000003', 'Assigned Stylist', 'active'),
  ('a8160000-0000-4000-8000-000000000002', 'a8100000-0000-4000-8000-000000000001', null, 'Other Stylist', 'active');
insert into public.staff_branch_assignments (organization_id, branch_id, staff_id)
values
  ('a8100000-0000-4000-8000-000000000001', 'a8120000-0000-4000-8000-000000000001', 'a8160000-0000-4000-8000-000000000001'),
  ('a8100000-0000-4000-8000-000000000001', 'a8120000-0000-4000-8000-000000000001', 'a8160000-0000-4000-8000-000000000002');
insert into public.staff_service_eligibility (organization_id, branch_id, staff_id, service_id)
values
  ('a8100000-0000-4000-8000-000000000001', 'a8120000-0000-4000-8000-000000000001', 'a8160000-0000-4000-8000-000000000001', 'a8150000-0000-4000-8000-000000000001'),
  ('a8100000-0000-4000-8000-000000000001', 'a8120000-0000-4000-8000-000000000001', 'a8160000-0000-4000-8000-000000000001', 'a8150000-0000-4000-8000-000000000002'),
  ('a8100000-0000-4000-8000-000000000001', 'a8120000-0000-4000-8000-000000000001', 'a8160000-0000-4000-8000-000000000002', 'a8150000-0000-4000-8000-000000000001');
insert into public.staff_schedule_rules (organization_id, branch_id, staff_id, day_of_week, is_day_off, opens_at, closes_at, breaks)
select 'a8100000-0000-4000-8000-000000000001', 'a8120000-0000-4000-8000-000000000001', staff_id, day,
  day = 0, case when day = 0 then null else time '09:00' end, case when day = 0 then null else time '20:00' end,
  case when day = 1 and staff_id = 'a8160000-0000-4000-8000-000000000001'
    then '[{"starts_at":"16:00","ends_at":"17:00"}]'::jsonb else '[]'::jsonb end
from (values ('a8160000-0000-4000-8000-000000000001'::uuid), ('a8160000-0000-4000-8000-000000000002'::uuid)) staff(staff_id)
cross join generate_series(0, 6) day;
insert into public.staff_schedule_exceptions (organization_id, branch_id, staff_id, exception_type, starts_at, ends_at, status, reason)
values ('a8100000-0000-4000-8000-000000000001', 'a8120000-0000-4000-8000-000000000001',
  'a8160000-0000-4000-8000-000000000001', 'leave',
  ((current_setting('salonos.booking_monday')::date + 1 + time '14:00') at time zone 'Asia/Kolkata'),
  ((current_setting('salonos.booking_monday')::date + 1 + time '16:00') at time zone 'Asia/Kolkata'), 'active', 'Test leave');
insert into public.customers (id, organization_id, display_name, phone, email, created_branch_id, created_by, updated_by)
values ('a8170000-0000-4000-8000-000000000001', 'a8100000-0000-4000-8000-000000000001',
  'Scheduling Customer', '+919111111111', 'schedule-customer@example.test', 'a8120000-0000-4000-8000-000000000001',
  '81000000-0000-4000-8000-000000000001', '81000000-0000-4000-8000-000000000001');
insert into public.customer_branch_profiles (organization_id, branch_id, customer_id)
values ('a8100000-0000-4000-8000-000000000001', 'a8120000-0000-4000-8000-000000000001', 'a8170000-0000-4000-8000-000000000001');

select ok(not has_table_privilege('authenticated', 'public.appointments', 'INSERT'), 'appointment writes cannot bypass the validated RPC boundary');
select ok(not has_table_privilege('authenticated', 'public.staff_booking_slots', 'SELECT'), 'internal staff booking slots are not directly exposed');
select ok((select bool_and(c.relrowsecurity) from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relname in ('appointments','appointment_services','staff_booking_slots','appointment_status_events')),
  'all scheduling tables enable RLS');
select is((select count(*)::integer from public.role_capabilities where role = 'receptionist'
  and capability in ('appointment.read','appointment.manage')), 2, 'receptionists have read and booking capabilities');
select is((select count(*)::integer from public.role_capabilities where role = 'stylist_therapist'
  and capability in ('appointment.read','appointment.service.manage')), 2, 'stylists have assigned appointment and service-progress capabilities');

set local role authenticated;
select set_config('salonos.appointment_one', public.create_appointment(
  'a8100000-0000-4000-8000-000000000001','a8120000-0000-4000-8000-000000000001','a8170000-0000-4000-8000-000000000001',
  current_setting('salonos.booking_monday')::date, time '11:00',
  '[{"serviceId":"a8150000-0000-4000-8000-000000000001","staffId":"a8160000-0000-4000-8000-000000000001"},{"serviceId":"a8150000-0000-4000-8000-000000000002","staffId":"a8160000-0000-4000-8000-000000000001"}]'::jsonb
)::text, true);
select isnt(current_setting('salonos.appointment_one'), '', 'owner creates a multi-service appointment atomically');
select is((select count(*)::integer from public.list_eligible_appointment_staff('a8100000-0000-4000-8000-000000000001','a8120000-0000-4000-8000-000000000001',current_setting('salonos.booking_monday')::date,array['a8150000-0000-4000-8000-000000000001'::uuid])), 2, 'booking provider lookup exposes only eligible staff names for requested services');
select is((select status from public.appointments where id = current_setting('salonos.appointment_one')::uuid), 'booked', 'new appointment begins booked');
select is((select scheduled_end_at - scheduled_start_at from public.appointments where id = current_setting('salonos.appointment_one')::uuid), interval '90 minutes', 'parent duration includes service time and each service buffer');
select is((select count(*)::integer from public.appointment_services where appointment_id = current_setting('salonos.appointment_one')::uuid), 2, 'appointment stores both service lines');
select is((select scheduled_start_at from public.appointment_services where appointment_id = current_setting('salonos.appointment_one')::uuid and line_order = 2),
  (select scheduled_start_at + interval '55 minutes' from public.appointments where id = current_setting('salonos.appointment_one')::uuid), 'service lines are sequential and the first buffer delays the next service');
select is((select price_amount_snapshot from public.appointment_services where appointment_id = current_setting('salonos.appointment_one')::uuid and service_id = 'a8150000-0000-4000-8000-000000000001'), 1000::numeric, 'appointment persists the trusted service price snapshot');
reset role;
select is((select count(*)::integer from public.staff_booking_slots where appointment_id = current_setting('salonos.appointment_one')::uuid and status = 'active'), 2, 'each service receives an exclusive staff booking slot');
set local role authenticated;
select throws_ok($$select public.create_appointment('a8100000-0000-4000-8000-000000000001','a8120000-0000-4000-8000-000000000001','a8170000-0000-4000-8000-000000000001',current_setting('salonos.booking_monday')::date,time '11:30','[{"serviceId":"a8150000-0000-4000-8000-000000000001","staffId":"a8160000-0000-4000-8000-000000000001"}]'::jsonb)$$,
  '23P01', null, 'overlapping staff booking is rejected by the exclusion constraint');
select is((select count(*)::integer from public.appointments where organization_id = 'a8100000-0000-4000-8000-000000000001'), 1, 'a failed booking leaves no partial appointment');
select throws_ok($$select public.create_appointment('a8100000-0000-4000-8000-000000000001','a8120000-0000-4000-8000-000000000001','a8170000-0000-4000-8000-000000000001',(current_setting('salonos.booking_monday')::date + 6),time '11:00','[{"serviceId":"a8150000-0000-4000-8000-000000000001","staffId":"a8160000-0000-4000-8000-000000000001"}]'::jsonb)$$,
  'P0001', null, 'booking on a closed branch day is rejected');
select throws_ok($$select public.create_appointment('a8100000-0000-4000-8000-000000000001','a8120000-0000-4000-8000-000000000001','a8170000-0000-4000-8000-000000000001',current_setting('salonos.booking_monday')::date,time '16:00','[{"serviceId":"a8150000-0000-4000-8000-000000000001","staffId":"a8160000-0000-4000-8000-000000000001"}]'::jsonb)$$,
  'P0001', null, 'booking across a recurring staff break is rejected');
select throws_ok($$select public.create_appointment('a8100000-0000-4000-8000-000000000001','a8120000-0000-4000-8000-000000000001','a8170000-0000-4000-8000-000000000001',(current_setting('salonos.booking_monday')::date + 1),time '14:30','[{"serviceId":"a8150000-0000-4000-8000-000000000001","staffId":"a8160000-0000-4000-8000-000000000001"}]'::jsonb)$$,
  'P0001', null, 'booking across approved staff leave is rejected');
select throws_ok($$select public.create_appointment('a8100000-0000-4000-8000-000000000001','a8120000-0000-4000-8000-000000000001','a8170000-0000-4000-8000-000000000001',current_setting('salonos.booking_monday')::date,time '14:00','[{"serviceId":"a8150000-0000-4000-8000-000000000002","staffId":"a8160000-0000-4000-8000-000000000002"}]'::jsonb)$$,
  'P0001', null, 'staff without service eligibility cannot be booked for that service');

select set_config('salonos.appointment_two', public.create_appointment(
  'a8100000-0000-4000-8000-000000000001','a8120000-0000-4000-8000-000000000001','a8170000-0000-4000-8000-000000000001',
  current_setting('salonos.booking_monday')::date, time '18:00',
  '[{"serviceId":"a8150000-0000-4000-8000-000000000001","staffId":"a8160000-0000-4000-8000-000000000001"}]'::jsonb
)::text, true);
select set_config('salonos.appointment_other', public.create_appointment(
  'a8100000-0000-4000-8000-000000000001','a8120000-0000-4000-8000-000000000001','a8170000-0000-4000-8000-000000000001',
  (current_setting('salonos.booking_monday')::date + 1), time '11:00',
  '[{"serviceId":"a8150000-0000-4000-8000-000000000001","staffId":"a8160000-0000-4000-8000-000000000002"}]'::jsonb
)::text, true);
select isnt(current_setting('salonos.appointment_other'), '', 'another eligible staff member can receive a separate booking');
select throws_ok($$select public.reschedule_appointment('a8100000-0000-4000-8000-000000000001','a8120000-0000-4000-8000-000000000001',current_setting('salonos.appointment_one')::uuid,current_setting('salonos.booking_monday')::date,time '18:00','Customer request')$$,
  '23P01', null, 'reschedule conflict rolls back against another staff reservation');
select throws_ok($$select public.reschedule_appointment('a8100000-0000-4000-8000-000000000001','a8120000-0000-4000-8000-000000000001',current_setting('salonos.appointment_one')::uuid,current_setting('salonos.booking_monday')::date,time '16:00','')$$,
  'P0001', null, 'reschedule rechecks staff breaks');
select public.reschedule_appointment('a8100000-0000-4000-8000-000000000001','a8120000-0000-4000-8000-000000000001',current_setting('salonos.appointment_one')::uuid,current_setting('salonos.booking_monday')::date,time '13:00','Customer request');
select is((select scheduled_start_at at time zone 'Asia/Kolkata' from public.appointments where id = current_setting('salonos.appointment_one')::uuid),
  current_setting('salonos.booking_monday')::date + time '13:00', 'successful reschedule updates the branch-local appointment start');
select ok(exists (select 1 from public.appointment_status_events where appointment_id = current_setting('salonos.appointment_one')::uuid
  and event_type = 'rescheduled' and details ? 'old_start_at' and details ? 'new_start_at'), 'reschedule records old and new times in the append-only event log');

select public.check_in_appointment('a8100000-0000-4000-8000-000000000001','a8120000-0000-4000-8000-000000000001',current_setting('salonos.appointment_one')::uuid);
select is((select status from public.appointments where id = current_setting('salonos.appointment_one')::uuid), 'checked_in', 'reception check-in changes appointment status');
select public.start_appointment_service('a8100000-0000-4000-8000-000000000001','a8120000-0000-4000-8000-000000000001',current_setting('salonos.appointment_one')::uuid,
  (select id from public.appointment_services where appointment_id = current_setting('salonos.appointment_one')::uuid and line_order = 1));
select is((select status from public.appointments where id = current_setting('salonos.appointment_one')::uuid), 'in_service', 'first service starts the appointment service lifecycle');
select throws_ok($$select public.start_appointment_service('a8100000-0000-4000-8000-000000000001','a8120000-0000-4000-8000-000000000001',current_setting('salonos.appointment_one')::uuid,(select id from public.appointment_services where appointment_id = current_setting('salonos.appointment_one')::uuid and line_order = 2))$$,
  'P0001', null, 'later sequential service cannot begin until earlier service completes');
select public.complete_appointment_service('a8100000-0000-4000-8000-000000000001','a8120000-0000-4000-8000-000000000001',current_setting('salonos.appointment_one')::uuid,
  (select id from public.appointment_services where appointment_id = current_setting('salonos.appointment_one')::uuid and line_order = 1));
select is((select status from public.appointments where id = current_setting('salonos.appointment_one')::uuid), 'in_service', 'appointment stays in service when later lines remain');
select public.start_appointment_service('a8100000-0000-4000-8000-000000000001','a8120000-0000-4000-8000-000000000001',current_setting('salonos.appointment_one')::uuid,
  (select id from public.appointment_services where appointment_id = current_setting('salonos.appointment_one')::uuid and line_order = 2));
select public.complete_appointment_service('a8100000-0000-4000-8000-000000000001','a8120000-0000-4000-8000-000000000001',current_setting('salonos.appointment_one')::uuid,
  (select id from public.appointment_services where appointment_id = current_setting('salonos.appointment_one')::uuid and line_order = 2));
select is((select status from public.appointments where id = current_setting('salonos.appointment_one')::uuid), 'completed', 'appointment completes only when every service line is complete');
select ok((select count(*) >= 5 from public.appointment_status_events where appointment_id = current_setting('salonos.appointment_one')::uuid), 'create, reschedule, check-in and service steps remain in lifecycle history');

select set_config('salonos.appointment_cancel', public.create_appointment(
  'a8100000-0000-4000-8000-000000000001','a8120000-0000-4000-8000-000000000001','a8170000-0000-4000-8000-000000000001',
  current_setting('salonos.booking_monday')::date, time '19:00',
  '[{"serviceId":"a8150000-0000-4000-8000-000000000001","staffId":"a8160000-0000-4000-8000-000000000001"}]'::jsonb
)::text, true);
select public.cancel_appointment('a8100000-0000-4000-8000-000000000001','a8120000-0000-4000-8000-000000000001',current_setting('salonos.appointment_cancel')::uuid,'Customer called to cancel');
select is((select status from public.appointments where id = current_setting('salonos.appointment_cancel')::uuid), 'cancelled', 'cancellation records terminal status');
reset role;
select is((select count(*)::integer from public.staff_booking_slots where appointment_id = current_setting('salonos.appointment_cancel')::uuid and status = 'active'), 0, 'cancellation releases every staff booking slot');
set local role authenticated;
select isnt(public.create_appointment(
  'a8100000-0000-4000-8000-000000000001','a8120000-0000-4000-8000-000000000001','a8170000-0000-4000-8000-000000000001',
  current_setting('salonos.booking_monday')::date, time '19:00',
  '[{"serviceId":"a8150000-0000-4000-8000-000000000001","staffId":"a8160000-0000-4000-8000-000000000001"}]'::jsonb
)::text, '', 'cancelled appointment releases availability for a replacement booking');

reset role;
select set_config('salonos.appointment_past', gen_random_uuid()::text, true);
insert into public.appointments (id, organization_id, branch_id, customer_id, status, scheduled_start_at, scheduled_end_at, business_date, created_by_membership_id, created_by, updated_by)
values (current_setting('salonos.appointment_past')::uuid, 'a8100000-0000-4000-8000-000000000001', 'a8120000-0000-4000-8000-000000000001',
  'a8170000-0000-4000-8000-000000000001', 'booked', now() - interval '2 hours', now() - interval '1 hour',
  (now() at time zone 'Asia/Kolkata')::date, 'a8110000-0000-4000-8000-000000000001', '81000000-0000-4000-8000-000000000001', '81000000-0000-4000-8000-000000000001');
insert into public.appointment_services (organization_id, branch_id, appointment_id, line_order, service_id, staff_id, scheduled_start_at, scheduled_end_at, duration_minutes_snapshot, buffer_minutes_snapshot, price_amount_snapshot, currency)
values ('a8100000-0000-4000-8000-000000000001','a8120000-0000-4000-8000-000000000001',current_setting('salonos.appointment_past')::uuid,1,
  'a8150000-0000-4000-8000-000000000001','a8160000-0000-4000-8000-000000000001',now() - interval '2 hours',now() - interval '1 hour',60,0,1000,'INR');
insert into public.staff_booking_slots (organization_id, branch_id, appointment_id, appointment_service_id, staff_id, starts_at, ends_at)
select organization_id, branch_id, appointment_id, id, staff_id, scheduled_start_at, scheduled_end_at
from public.appointment_services where appointment_id = current_setting('salonos.appointment_past')::uuid;
set local role authenticated;
select public.mark_appointment_no_show('a8100000-0000-4000-8000-000000000001','a8120000-0000-4000-8000-000000000001',current_setting('salonos.appointment_past')::uuid);
select is((select status from public.appointments where id = current_setting('salonos.appointment_past')::uuid), 'no_show', 'past booked appointment can be marked no-show');
reset role;
select is((select status from public.staff_booking_slots where appointment_id = current_setting('salonos.appointment_past')::uuid), 'released', 'no-show releases staff slots');
set local role authenticated;

select is((select count(*)::integer from public.appointments where id = current_setting('salonos.appointment_one')::uuid), 1, 'owner can read the organization appointment');
select is((select count(*)::integer from public.audit_logs where entity_type = 'appointments' and entity_id = current_setting('salonos.appointment_one')::uuid
  and details ? 'customer_name'), 0, 'appointment audit details do not copy customer identity');
select throws_ok($$update public.appointment_status_events set reason = 'rewritten' where appointment_id = current_setting('salonos.appointment_one')::uuid$$,
  '42501', null, 'application role cannot rewrite lifecycle events');

select set_config('request.jwt.claims', '{"sub":"82000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select is((select count(*)::integer from public.appointments where organization_id = 'a8100000-0000-4000-8000-000000000001'), 6, 'receptionist sees all appointments at the assigned branch');
select throws_ok($$select public.create_appointment('a8100000-0000-4000-8000-000000000001','a8130000-0000-4000-8000-000000000002','a8170000-0000-4000-8000-000000000001',current_setting('salonos.booking_monday')::date,time '11:00','[{"serviceId":"a8150000-0000-4000-8000-000000000001","staffId":"a8160000-0000-4000-8000-000000000001"}]'::jsonb)$$,
  '42501', null, 'receptionist cannot book at an unassigned branch');
select throws_ok($$insert into public.appointments (organization_id, branch_id, customer_id, scheduled_start_at, scheduled_end_at, business_date, created_by_membership_id) values ('a8100000-0000-4000-8000-000000000001','a8120000-0000-4000-8000-000000000001','a8170000-0000-4000-8000-000000000001',now(),now()+interval '1 hour',current_date,'a8210000-0000-4000-8000-000000000002')$$,
  '42501', null, 'direct appointment insertion is denied outside the booking routine');

select set_config('request.jwt.claims', '{"sub":"83000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select is((select count(*)::integer from public.appointments where id = current_setting('salonos.appointment_other')::uuid), 0, 'stylist cannot read an appointment assigned to another staff member');
select is((select count(*)::integer from public.appointments where id = current_setting('salonos.appointment_one')::uuid), 1, 'stylist reads their assigned appointment');
select is((select count(*)::integer from public.appointment_services where appointment_id = current_setting('salonos.appointment_other')::uuid), 0, 'stylist cannot read another staff member service assignment');
select is((select customer_name from public.get_appointment_customer_names('a8100000-0000-4000-8000-000000000001','a8120000-0000-4000-8000-000000000001',current_setting('salonos.booking_monday')::date) where appointment_id = current_setting('salonos.appointment_one')::uuid), 'Scheduling Customer', 'stylist can see only the customer name needed for their appointment context');
select throws_ok($$select public.create_appointment('a8100000-0000-4000-8000-000000000001','a8120000-0000-4000-8000-000000000001','a8170000-0000-4000-8000-000000000001',current_setting('salonos.booking_monday')::date,time '11:00','[{"serviceId":"a8150000-0000-4000-8000-000000000001","staffId":"a8160000-0000-4000-8000-000000000001"}]'::jsonb)$$,
  '42501', null, 'stylist cannot create an appointment');

select set_config('request.jwt.claims', '{"sub":"85000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
select is((select count(*)::integer from public.appointments where organization_id = 'a8100000-0000-4000-8000-000000000001'), 0, 'another organization owner cannot read this tenant appointments');
select set_config('request.jwt.claims', '{"sub":"84000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
select is((select count(*)::integer from public.appointments where id = current_setting('salonos.appointment_one')::uuid), 1, 'branch manager can read appointments at an assigned branch');
select is((select count(*)::integer from public.appointments where id = current_setting('salonos.appointment_other')::uuid), 1, 'branch manager sees other staff appointments at the assigned branch');

reset role;
update public.branch_business_hours set opens_at = time '00:00', closes_at = time '24:00', is_closed = false
where organization_id = 'a8100000-0000-4000-8000-000000000001' and branch_id = 'a8120000-0000-4000-8000-000000000001'
  and day_of_week = extract(dow from now() at time zone 'Asia/Kolkata')::smallint;
update public.staff_schedule_rules set is_day_off = false, opens_at = time '00:00', closes_at = time '24:00', breaks = '[]'::jsonb
where organization_id = 'a8100000-0000-4000-8000-000000000001' and branch_id = 'a8120000-0000-4000-8000-000000000001'
  and staff_id in ('a8160000-0000-4000-8000-000000000001','a8160000-0000-4000-8000-000000000002')
  and day_of_week = extract(dow from now() at time zone 'Asia/Kolkata')::smallint;
select ok((select c.relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relname = 'walk_in_queue_entries'), 'walk-in queue has RLS enabled');
select ok(has_table_privilege('authenticated', 'public.walk_in_queue_entries', 'SELECT'), 'authenticated users have read permission before queue RLS scope');
select ok(not has_table_privilege('authenticated', 'public.walk_in_queue_entries', 'INSERT'), 'queue writes cannot bypass the validated routines');
select ok(not has_table_privilege('authenticated', 'public.walk_in_queue_entries', 'UPDATE'), 'queue assignment state cannot be changed directly');

select set_config('request.jwt.claims', '{"sub":"82000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
set local role authenticated;
select set_config('salonos.walk_in_assigned', public.create_walk_in_appointment(
  'a8100000-0000-4000-8000-000000000001','a8120000-0000-4000-8000-000000000001','a8170000-0000-4000-8000-000000000001',
  '[{"serviceId":"a8150000-0000-4000-8000-000000000001","staffId":"a8160000-0000-4000-8000-000000000002"}]'::jsonb,
  'c8200000-0000-4000-8000-000000000002'
)::text, true);
select is((select source || ':' || status from public.appointments where id = current_setting('salonos.walk_in_assigned')::uuid),
  'walk_in:checked_in', 'immediately assigned walk-in uses the same checked-in appointment lifecycle');
select is((select status from public.walk_in_queue_entries where appointment_id = current_setting('salonos.walk_in_assigned')::uuid),
  'assigned', 'immediately assigned walk-in enters the queue as assigned');
reset role;
select is((select count(*)::integer from public.staff_booking_slots where appointment_id = current_setting('salonos.walk_in_assigned')::uuid and status = 'active'),
  1, 'immediately assigned walk-in reserves staff time before confirmation');
set local role authenticated;
select is(public.create_walk_in_appointment(
  'a8100000-0000-4000-8000-000000000001','a8120000-0000-4000-8000-000000000001','a8170000-0000-4000-8000-000000000001',
  '[{"serviceId":"a8150000-0000-4000-8000-000000000001","staffId":"a8160000-0000-4000-8000-000000000002"}]'::jsonb,
  'c8200000-0000-4000-8000-000000000002'
)::text, current_setting('salonos.walk_in_assigned'), 'immediate walk-in retries return the original assigned visit');
select is((select count(*)::integer from public.walk_in_queue_entries where idempotency_key = 'c8200000-0000-4000-8000-000000000002'),
  1, 'immediate walk-in retry cannot duplicate a queue entry');

select set_config('salonos.walk_in_queued', public.create_walk_in_appointment(
  'a8100000-0000-4000-8000-000000000001','a8120000-0000-4000-8000-000000000001','a8170000-0000-4000-8000-000000000001',
  '[{"serviceId":"a8150000-0000-4000-8000-000000000001","staffId":null}]'::jsonb,
  'c8200000-0000-4000-8000-000000000001'
)::text, true);
select is((select source || ':' || status from public.appointments where id = current_setting('salonos.walk_in_queued')::uuid),
  'walk_in:checked_in', 'waiting walk-in uses the appointment lifecycle and is checked in at arrival');
select is((select count(*)::integer from public.appointment_services where appointment_id = current_setting('salonos.walk_in_queued')::uuid and staff_id is null),
  1, 'waiting queue service line remains unassigned');
select is((select status from public.walk_in_queue_entries where appointment_id = current_setting('salonos.walk_in_queued')::uuid),
  'waiting', 'unassigned walk-in receives a waiting queue entry');
reset role;
select is((select count(*)::integer from public.staff_booking_slots where appointment_id = current_setting('salonos.walk_in_queued')::uuid),
  0, 'unassigned queue entry reserves no staff slot');
set local role authenticated;
select is(public.create_walk_in_appointment(
  'a8100000-0000-4000-8000-000000000001','a8120000-0000-4000-8000-000000000001','a8170000-0000-4000-8000-000000000001',
  '[{"serviceId":"a8150000-0000-4000-8000-000000000001","staffId":null}]'::jsonb,
  'c8200000-0000-4000-8000-000000000001'
)::text, current_setting('salonos.walk_in_queued'), 'repeated walk-in request key returns the original appointment');
select is((select count(*)::integer from public.walk_in_queue_entries where idempotency_key = 'c8200000-0000-4000-8000-000000000001'),
  1, 'idempotent retry does not create a duplicate queue entry');
select throws_ok($$select public.create_walk_in_appointment('a8100000-0000-4000-8000-000000000001','a8120000-0000-4000-8000-000000000001','a8170000-0000-4000-8000-000000000001','[{"serviceId":"a8150000-0000-4000-8000-000000000002","staffId":null}]'::jsonb,'c8200000-0000-4000-8000-000000000001')$$,
  '22023', null, 'idempotency key cannot be reused for a changed walk-in payload');
select is((select count(*)::integer from public.walk_in_queue_entries where organization_id = 'a8100000-0000-4000-8000-000000000001'),
  2, 'receptionist can read queue rows only for the assigned branch');
select throws_ok($$select public.create_walk_in_appointment('a8100000-0000-4000-8000-000000000001','a8130000-0000-4000-8000-000000000002','a8170000-0000-4000-8000-000000000001','[{"serviceId":"a8150000-0000-4000-8000-000000000001","staffId":null}]'::jsonb,'c8200000-0000-4000-8000-000000000002')$$,
  '42501', null, 'receptionist cannot create a walk-in at an unassigned branch');
select throws_ok($$insert into public.walk_in_queue_entries (organization_id,branch_id,appointment_id,status,idempotency_key,request_payload,created_by_membership_id) values ('a8100000-0000-4000-8000-000000000001','a8120000-0000-4000-8000-000000000001',current_setting('salonos.walk_in_queued')::uuid,'waiting','c8200000-0000-4000-8000-000000000003','{}','a8210000-0000-4000-8000-000000000002')$$,
  '42501', null, 'authenticated users cannot insert directly into the walk-in queue');

select set_config('request.jwt.claims', '{"sub":"83000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select is((select count(*)::integer from public.walk_in_queue_entries), 0, 'stylist cannot browse the receptionist walk-in queue');
select is((select count(*)::integer from public.appointments where id = current_setting('salonos.walk_in_queued')::uuid), 0, 'stylist cannot read an unassigned walk-in appointment');
select set_config('request.jwt.claims', '{"sub":"81000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select throws_ok($$select public.start_appointment_service('a8100000-0000-4000-8000-000000000001','a8120000-0000-4000-8000-000000000001',current_setting('salonos.walk_in_queued')::uuid,(select id from public.appointment_services where appointment_id = current_setting('salonos.walk_in_queued')::uuid))$$,
  'P0001', 'APPOINTMENT_SERVICE_UNASSIGNED', 'service cannot start while its queue assignment is missing');

select set_config('request.jwt.claims', '{"sub":"82000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select public.assign_walk_in_queue_staff(
  'a8100000-0000-4000-8000-000000000001','a8120000-0000-4000-8000-000000000001',current_setting('salonos.walk_in_queued')::uuid,
  '[{"serviceId":"a8150000-0000-4000-8000-000000000001","staffId":"a8160000-0000-4000-8000-000000000001"}]'::jsonb);
select is((select status from public.walk_in_queue_entries where appointment_id = current_setting('salonos.walk_in_queued')::uuid),
  'assigned', 'staff assignment moves the queue entry to assigned');
reset role;
select is((select count(*)::integer from public.staff_booking_slots where appointment_id = current_setting('salonos.walk_in_queued')::uuid and status = 'active'),
  1, 'staff assignment reserves the live interval transactionally');
set local role authenticated;
select public.assign_walk_in_queue_staff(
  'a8100000-0000-4000-8000-000000000001','a8120000-0000-4000-8000-000000000001',current_setting('salonos.walk_in_queued')::uuid,
  '[{"serviceId":"a8150000-0000-4000-8000-000000000001","staffId":"a8160000-0000-4000-8000-000000000001"}]'::jsonb);
reset role;
select is((select count(*)::integer from public.staff_booking_slots where appointment_id = current_setting('salonos.walk_in_queued')::uuid and status = 'active'),
  1, 'repeated queue assignment does not duplicate staff reservations');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"83000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select is((select count(*)::integer from public.appointments where id = current_setting('salonos.walk_in_queued')::uuid),
  1, 'assigned stylist can read the walk-in appointment');
select lives_ok($$select public.start_appointment_service('a8100000-0000-4000-8000-000000000001','a8120000-0000-4000-8000-000000000001',current_setting('salonos.walk_in_queued')::uuid,(select id from public.appointment_services where appointment_id = current_setting('salonos.walk_in_queued')::uuid))$$,
  'assigned stylist can start the queued service');
select set_config('request.jwt.claims', '{"sub":"81000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select is((select status from public.walk_in_queue_entries where appointment_id = current_setting('salonos.walk_in_queued')::uuid),
  'in_service', 'queue status follows appointment service progress');
select set_config('request.jwt.claims', '{"sub":"83000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select lives_ok($$select public.complete_appointment_service('a8100000-0000-4000-8000-000000000001','a8120000-0000-4000-8000-000000000001',current_setting('salonos.walk_in_queued')::uuid,(select id from public.appointment_services where appointment_id = current_setting('salonos.walk_in_queued')::uuid))$$,
  'assigned stylist can complete the queued service');
select set_config('request.jwt.claims', '{"sub":"81000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select is((select status from public.walk_in_queue_entries where appointment_id = current_setting('salonos.walk_in_queued')::uuid),
  'completed', 'completed walk-in exits the active queue with retained status');
select set_config('request.jwt.claims', '{"sub":"85000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
select is((select count(*)::integer from public.walk_in_queue_entries), 0, 'another organization owner cannot read this tenant walk-in queue');

select set_config('request.jwt.claims', '{"sub":"81000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select set_config('salonos.dashboard_test_at',
  ((current_setting('salonos.booking_monday')::date + 7 + time '10:00') at time zone 'Asia/Kolkata')::text, true);
select is((select on_shift_count from public.get_branch_staff_availability(
  'a8100000-0000-4000-8000-000000000001','a8120000-0000-4000-8000-000000000001',current_setting('salonos.dashboard_test_at')::timestamptz)),
  2, 'dashboard counts only active staff scheduled during branch opening hours');
select is((select available_count from public.get_branch_staff_availability(
  'a8100000-0000-4000-8000-000000000001','a8120000-0000-4000-8000-000000000001',current_setting('salonos.dashboard_test_at')::timestamptz)),
  2, 'dashboard excludes no staff when all on-shift staff have no current reservation');

update public.staff_schedule_rules set breaks = '[{"starts_at":"10:00","ends_at":"10:30"}]'::jsonb
where organization_id = 'a8100000-0000-4000-8000-000000000001'
  and branch_id = 'a8120000-0000-4000-8000-000000000001'
  and staff_id = 'a8160000-0000-4000-8000-000000000001' and day_of_week = 1;
select is((select available_count from public.get_branch_staff_availability(
  'a8100000-0000-4000-8000-000000000001','a8120000-0000-4000-8000-000000000001',current_setting('salonos.dashboard_test_at')::timestamptz + interval '15 minutes')),
  1, 'dashboard does not count staff who are on a scheduled break');

insert into public.staff_schedule_exceptions (
  organization_id, branch_id, staff_id, exception_type, starts_at, ends_at, reason
) values (
  'a8100000-0000-4000-8000-000000000001','a8120000-0000-4000-8000-000000000001',
  'a8160000-0000-4000-8000-000000000002','leave',
  current_setting('salonos.dashboard_test_at')::timestamptz,
  current_setting('salonos.dashboard_test_at')::timestamptz + interval '30 minutes','Test leave'
);
select is((select available_count from public.get_branch_staff_availability(
  'a8100000-0000-4000-8000-000000000001','a8120000-0000-4000-8000-000000000001',current_setting('salonos.dashboard_test_at')::timestamptz + interval '15 minutes')),
  0, 'dashboard excludes staff on an active leave exception as well as scheduled breaks');

select set_config('request.jwt.claims', '{"sub":"82000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select lives_ok($$select * from public.get_branch_staff_availability(
  'a8100000-0000-4000-8000-000000000001','a8120000-0000-4000-8000-000000000001',current_setting('salonos.dashboard_test_at')::timestamptz)$$,
  'receptionist can query the aggregate for their assigned branch');
select throws_ok($$select * from public.get_branch_staff_availability(
  'a8100000-0000-4000-8000-000000000001','a8130000-0000-4000-8000-000000000002',current_setting('salonos.dashboard_test_at')::timestamptz)$$,
  '42501', null, 'receptionist cannot query another unassigned branch in the same organization');

select set_config('request.jwt.claims', '{"sub":"83000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select throws_ok($$select * from public.get_branch_staff_availability(
  'a8100000-0000-4000-8000-000000000001','a8120000-0000-4000-8000-000000000001',current_setting('salonos.dashboard_test_at')::timestamptz)$$,
  '42501', null, 'staff without appointment management cannot query branch availability');
select set_config('request.jwt.claims', '{"sub":"85000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
select throws_ok($$select * from public.get_branch_staff_availability(
  'a8100000-0000-4000-8000-000000000001','a8120000-0000-4000-8000-000000000001',current_setting('salonos.dashboard_test_at')::timestamptz)$$,
  '42501', null, 'a different tenant cannot query this branch availability');
select ok(not has_function_privilege('anon', 'public.get_branch_staff_availability(uuid,uuid,timestamptz)', 'execute'),
  'anonymous callers cannot execute the branch availability entry point');

select * from finish();
rollback;
