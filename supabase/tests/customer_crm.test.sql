begin;
select plan(39);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('71000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'crm-owner-a@example.test', '', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('72000000-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'crm-owner-b@example.test', '', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('73000000-0000-4000-8000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'crm-manager-a@example.test', '', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('74000000-0000-4000-8000-000000000004', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'crm-reception-a@example.test', '', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('75000000-0000-4000-8000-000000000005', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'crm-stylist-a@example.test', '', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now());
insert into public.user_profiles (id, auth_user_id, display_name) values
  ('71100000-0000-4000-8000-000000000001', '71000000-0000-4000-8000-000000000001', 'CRM Owner A'),
  ('72200000-0000-4000-8000-000000000002', '72000000-0000-4000-8000-000000000002', 'CRM Owner B'),
  ('73300000-0000-4000-8000-000000000003', '73000000-0000-4000-8000-000000000003', 'CRM Manager A'),
  ('74400000-0000-4000-8000-000000000004', '74000000-0000-4000-8000-000000000004', 'CRM Reception A'),
  ('75500000-0000-4000-8000-000000000005', '75000000-0000-4000-8000-000000000005', 'CRM Stylist A');
insert into public.organizations (id, display_name, status, created_by) values
  ('a7100000-0000-4000-8000-000000000001', 'CRM Tenant A', 'active', '71000000-0000-4000-8000-000000000001'),
  ('b7200000-0000-4000-8000-000000000002', 'CRM Tenant B', 'active', '72000000-0000-4000-8000-000000000002');
insert into public.organization_memberships (id, organization_id, user_profile_id, role) values
  ('a7110000-0000-4000-8000-000000000001', 'a7100000-0000-4000-8000-000000000001', '71100000-0000-4000-8000-000000000001', 'organization_owner'),
  ('b7220000-0000-4000-8000-000000000002', 'b7200000-0000-4000-8000-000000000002', '72200000-0000-4000-8000-000000000002', 'organization_owner'),
  ('a7330000-0000-4000-8000-000000000003', 'a7100000-0000-4000-8000-000000000001', '73300000-0000-4000-8000-000000000003', 'branch_manager'),
  ('a7440000-0000-4000-8000-000000000004', 'a7100000-0000-4000-8000-000000000001', '74400000-0000-4000-8000-000000000004', 'receptionist'),
  ('a7550000-0000-4000-8000-000000000005', 'a7100000-0000-4000-8000-000000000001', '75500000-0000-4000-8000-000000000005', 'stylist_therapist');
insert into public.branches (id, organization_id, name, code, time_zone, status) values
  ('a7120000-0000-4000-8000-000000000001', 'a7100000-0000-4000-8000-000000000001', 'CRM A Central', 'CRMA1', 'Asia/Kolkata', 'active'),
  ('a7130000-0000-4000-8000-000000000002', 'a7100000-0000-4000-8000-000000000001', 'CRM A North', 'CRMA2', 'Asia/Kolkata', 'active'),
  ('b7230000-0000-4000-8000-000000000002', 'b7200000-0000-4000-8000-000000000002', 'CRM B Central', 'CRMB1', 'Asia/Kolkata', 'active');
insert into public.membership_branches (organization_id, membership_id, branch_id) values
  ('a7100000-0000-4000-8000-000000000001', 'a7330000-0000-4000-8000-000000000003', 'a7120000-0000-4000-8000-000000000001'),
  ('a7100000-0000-4000-8000-000000000001', 'a7440000-0000-4000-8000-000000000004', 'a7120000-0000-4000-8000-000000000001'),
  ('a7100000-0000-4000-8000-000000000001', 'a7550000-0000-4000-8000-000000000005', 'a7120000-0000-4000-8000-000000000001');

select set_config('request.jwt.claims', '{"sub":"71000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
set local role authenticated;
select set_config('salonos.crm_staff', public.create_staff_member_for_branch(
  'a7100000-0000-4000-8000-000000000001', 'a7120000-0000-4000-8000-000000000001', 'CRM Preferred Stylist', 'Stylist', null, null)::text, true);
select isnt(current_setting('salonos.crm_staff'), '', 'owner creates an active preferred stylist');
select set_config('salonos.crm_customer', public.create_customer_for_branch(
  'a7100000-0000-4000-8000-000000000001', 'a7120000-0000-4000-8000-000000000001', '  Priya Shah  ', ' PRIYA@EXAMPLE.TEST ', '+91 (98765) 43210')::text, true);
select isnt(current_setting('salonos.crm_customer'), '', 'authorized owner creates a customer and branch profile atomically');
select is((select display_name from public.customers where id = current_setting('salonos.crm_customer')::uuid), 'Priya Shah', 'customer name is trimmed at the database boundary');
select is((select email from public.customers where id = current_setting('salonos.crm_customer')::uuid), 'priya@example.test', 'customer email is normalized at the database boundary');
select is((select normalized_phone from public.customers where id = current_setting('salonos.crm_customer')::uuid), '+919876543210', 'formatted phone receives a stable organization duplicate key');
select is((select count(*)::integer from public.customer_branch_profiles where customer_id = current_setting('salonos.crm_customer')::uuid and branch_id = 'a7120000-0000-4000-8000-000000000001'), 1, 'new customer has one local branch profile');
select is((select details ? 'email' or details ? 'phone' from public.audit_logs where entity_type = 'customers' and entity_id = current_setting('salonos.crm_customer')::uuid limit 1), false, 'customer audit details omit contact values');
select throws_ok($$select public.create_customer_for_branch('a7100000-0000-4000-8000-000000000001','a7120000-0000-4000-8000-000000000001','Duplicate Phone','other@example.test','+91 9876543210')$$, '23505', null, 'normalized phone uniqueness prevents a duplicate within the organization');
select throws_ok($$select public.create_customer_for_branch('a7100000-0000-4000-8000-000000000001','a7120000-0000-4000-8000-000000000001','Duplicate Email','priya@example.test','+91 9999988888')$$, '23505', null, 'normalized email uniqueness prevents a duplicate within the organization');
select is((select count(*)::integer from public.search_customers('a7100000-0000-4000-8000-000000000001','a7120000-0000-4000-8000-000000000001','pri','active') where customer_id = current_setting('salonos.crm_customer')::uuid), 1, 'prefix search finds a customer in the active branch');
select is((select count(*)::integer from public.search_customers('a7100000-0000-4000-8000-000000000001','a7120000-0000-4000-8000-000000000001','%','all')), 0, 'search metacharacters are treated literally');

insert into public.customer_consents (organization_id, customer_id, channel, purpose, status, evidence_reference)
values ('a7100000-0000-4000-8000-000000000001', current_setting('salonos.crm_customer')::uuid, 'email', 'appointment_updates', 'granted', 'Verbal consent at reception');
select is((select status from public.customer_consents where customer_id = current_setting('salonos.crm_customer')::uuid order by recorded_at desc limit 1), 'granted', 'consent grant is recorded as an immutable event');
insert into public.customer_consents (organization_id, customer_id, channel, purpose, status, evidence_reference)
values ('a7100000-0000-4000-8000-000000000001', current_setting('salonos.crm_customer')::uuid, 'email', 'appointment_updates', 'revoked', 'Customer opt-out');
select is((select count(*)::integer from public.customer_consents where customer_id = current_setting('salonos.crm_customer')::uuid and purpose = 'appointment_updates'), 2, 'consent revocation appends history instead of rewriting the grant');
select throws_ok($$update public.customer_consents set status = 'granted' where customer_id = current_setting('salonos.crm_customer')::uuid$$, '42501', null, 'authenticated application users cannot edit consent history');
insert into public.customer_notes (organization_id, branch_id, customer_id, note_type, content, visibility)
values ('a7100000-0000-4000-8000-000000000001', 'a7120000-0000-4000-8000-000000000001', current_setting('salonos.crm_customer')::uuid, 'preference', 'Prefers a quiet appointment.', 'branch');
select is((select count(*)::integer from public.customer_notes where customer_id = current_setting('salonos.crm_customer')::uuid), 1, 'owner can create a branch-scoped preference note');
select is((select details ? 'content' from public.audit_logs where entity_type = 'customer_notes' and entity_id = current_setting('salonos.crm_customer')::uuid limit 1), false, 'customer note text is excluded from audit details');
select is(public.link_customer_to_branch('a7100000-0000-4000-8000-000000000001', 'a7130000-0000-4000-8000-000000000002', current_setting('salonos.crm_customer')::uuid), 1, 'organization owner intentionally shares a customer with a second branch');
select is(public.link_customer_to_branch('a7100000-0000-4000-8000-000000000001', 'a7130000-0000-4000-8000-000000000002', current_setting('salonos.crm_customer')::uuid), 0, 'repeating a branch link is idempotent');
select set_config('salonos.crm_other_customer', public.create_customer_for_branch(
  'a7100000-0000-4000-8000-000000000001', 'a7130000-0000-4000-8000-000000000002', 'Nisha Rao', null, null)::text, true);
select set_config('request.jwt.claims', '{"sub":"72000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select set_config('salonos.crm_customer_b', public.create_customer_for_branch(
  'b7200000-0000-4000-8000-000000000002', 'b7230000-0000-4000-8000-000000000002', 'Priya B', 'priya@example.test', '+91 9876543210')::text, true);
select isnt(current_setting('salonos.crm_customer_b'), '', 'the same contact identifier is allowed in another organization');
select set_config('request.jwt.claims', '{"sub":"71000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select is((select count(*)::integer from public.customers where id = current_setting('salonos.crm_customer')::uuid), 1, 'owner sees the organization customer');
select is((select count(*)::integer from public.customers where id = current_setting('salonos.crm_customer_b')::uuid), 0, 'owner cannot read a customer in another organization');

select set_config('request.jwt.claims', '{"sub":"73000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
select is((select count(*)::integer from public.customers where id = current_setting('salonos.crm_customer')::uuid), 1, 'branch manager can read a customer linked to their branch');
select is((select count(*)::integer from public.customers where id = current_setting('salonos.crm_other_customer')::uuid), 0, 'branch manager cannot read an unlinked other-branch customer');
select throws_ok($$select public.create_customer_for_branch('a7100000-0000-4000-8000-000000000001','a7130000-0000-4000-8000-000000000002','Injected Customer',null,null)$$, '42501', null, 'branch manager cannot create a customer at an unassigned branch');
select throws_ok($$select public.link_customer_to_branch('a7100000-0000-4000-8000-000000000001','a7130000-0000-4000-8000-000000000002',current_setting('salonos.crm_customer')::uuid)$$, '42501', null, 'branch manager cannot link an existing customer to another branch');
insert into public.customer_notes (organization_id, branch_id, customer_id, note_type, content, visibility)
values ('a7100000-0000-4000-8000-000000000001', 'a7120000-0000-4000-8000-000000000001', current_setting('salonos.crm_customer')::uuid, 'service', 'Prefers a short consultation first.', 'branch');
select throws_ok($$insert into public.customer_notes (organization_id, branch_id, customer_id, note_type, content, visibility) values ('a7100000-0000-4000-8000-000000000001', null, current_setting('salonos.crm_customer')::uuid, 'general', 'Organization-wide note', 'organization')$$, '42501', null, 'branch manager cannot create an organization-wide note');
select throws_ok($$update public.customers set phone = '+91 9000000000' where id = current_setting('salonos.crm_customer')::uuid$$, '42501', null, 'branch managers cannot bypass the customer update RPC');
select public.update_customer_for_branch('a7100000-0000-4000-8000-000000000001','a7120000-0000-4000-8000-000000000001',current_setting('salonos.crm_customer')::uuid,'Priya Shah','priya@example.test','+91 (98765) 43210','active','email',current_setting('salonos.crm_staff')::uuid);
select is((select preferred_staff_id from public.customer_branch_profiles where customer_id = current_setting('salonos.crm_customer')::uuid and branch_id = 'a7120000-0000-4000-8000-000000000001'), current_setting('salonos.crm_staff')::uuid, 'branch manager can set a preferred active staff member in the branch');
select is((select count(*)::integer from public.customer_notes where customer_id = current_setting('salonos.crm_customer')::uuid and visibility = 'organization'), 0, 'branch manager cannot read organization-wide notes');
select is((select count(*)::integer from public.customer_consents where customer_id = current_setting('salonos.crm_customer')::uuid), 2, 'branch manager can read scoped consent history');
select throws_ok($$select public.record_customer_access('a7100000-0000-4000-8000-000000000001','a7130000-0000-4000-8000-000000000002',array[current_setting('salonos.crm_customer')::uuid],'view')$$, '42501', null, 'branch manager cannot audit access to an unassigned branch');
select public.record_customer_access('a7100000-0000-4000-8000-000000000001','a7120000-0000-4000-8000-000000000001',array[current_setting('salonos.crm_customer')::uuid],'view');
select set_config('request.jwt.claims', '{"sub":"71000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
select is((select actor_auth_user_id from public.audit_logs where event_name = 'customer.access.view' and entity_id = current_setting('salonos.crm_customer')::uuid order by created_at desc limit 1), '73000000-0000-4000-8000-000000000003'::uuid, 'customer detail reads are audited with the authenticated actor');

select set_config('request.jwt.claims', '{"sub":"74000000-0000-4000-8000-000000000004","role":"authenticated"}', true);
select is((select count(*)::integer from public.customers where id = current_setting('salonos.crm_customer')::uuid), 1, 'receptionist can read customer data for the assigned branch');
select is((select count(*)::integer from public.staff_profiles), 0, 'receptionist cannot enumerate staff to infer preferences');
select public.update_customer_for_branch('a7100000-0000-4000-8000-000000000001','a7120000-0000-4000-8000-000000000001',current_setting('salonos.crm_customer')::uuid,'Priya Shah','priya@example.test','+91 (98765) 43210','active','email','ffffffff-ffff-4fff-8fff-ffffffffffff');
select is((select preferred_staff_id from public.customer_branch_profiles where customer_id = current_setting('salonos.crm_customer')::uuid and branch_id = 'a7120000-0000-4000-8000-000000000001'), current_setting('salonos.crm_staff')::uuid, 'receptionist cannot tamper with a preferred staff assignment');
select is((select count(*)::integer from public.audit_logs where event_name like 'customer.%' and entity_id = current_setting('salonos.crm_customer')::uuid), 0, 'receptionist cannot read customer audit history');
select throws_ok($$delete from public.customer_consents where customer_id = current_setting('salonos.crm_customer')::uuid$$, '42501', null, 'consent history cannot be deleted by application roles');

select set_config('request.jwt.claims', '{"sub":"75000000-0000-4000-8000-000000000005","role":"authenticated"}', true);
select is((select count(*)::integer from public.customers where organization_id = 'a7100000-0000-4000-8000-000000000001'), 0, 'stylist cannot enumerate customer identities');
select is((select count(*)::integer from public.customer_notes where organization_id = 'a7100000-0000-4000-8000-000000000001'), 0, 'stylist cannot read customer-wide notes');

select * from finish();
rollback;
