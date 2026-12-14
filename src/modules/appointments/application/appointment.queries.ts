import { z } from "zod";
import { AppError } from "@/shared/errors";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { hasCapability } from "@/modules/identity-access/domain/permissions";
import { requireCapability } from "@/modules/identity-access/application/tenant-context";
import { appointmentWorkspaceSearchSchema } from "../validation/appointment.schemas";

type ServiceOption = {
  id: string;
  name: string;
  durationMinutes: number;
  bufferMinutes: number;
  price: string;
  currency: string;
  staff: { id: string; name: string }[];
};

type AppointmentItem = {
  id: string;
  customerName: string;
  status: string;
  source: string;
  startsAt: string;
  endsAt: string;
  services: { id: string; name: string; staffId: string | null; staffName: string; status: string; durationMinutes: number; bufferMinutes: number }[];
};

export type AppointmentWorkspaceData = {
  branchName: string;
  timeZone: string;
  businessDate: string;
  customerQuery: string;
  customerOptions: { id: string; name: string; contact: string }[];
  serviceOptions: ServiceOption[];
  appointments: AppointmentItem[];
  canManage: boolean;
  canProgress: boolean;
  previousDate: string;
  nextDate: string;
  todayDate: string;
};

export type AppointmentDetailData = {
  branchName: string;
  timeZone: string;
  appointment: AppointmentItem & { businessDate: string; cancellationReason: string };
  history: { id: string; eventType: string; fromStatus: string | null; toStatus: string; reason: string; occurredAt: string }[];
  canManage: boolean;
  canProgress: boolean;
  localStartDate: string;
  localStartTime: string;
  mayMarkNoShow: boolean;
};

function dateInZone(date: Date, timeZone: string) {
  const values = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  const part = (type: string) => values.find((value) => value.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function shiftDate(dateText: string, amount: number) {
  const [year, month, day] = dateText.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + amount));
  return date.toISOString().slice(0, 10);
}

function assertQuery<T>(result: { data: T | null; error: { message: string } | null }, message: string): T {
  if (result.error || result.data === null) throw new AppError("internal_error", message, 500);
  return result.data;
}

async function queryStaffNames(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  organizationId: string,
  branchId: string,
  businessDate: string,
  serviceIds: string[],
) {
  if (!serviceIds.length) return [] as { service_id: string; staff_id: string; staff_name: string }[];
  const result = await supabase.rpc("list_eligible_appointment_staff", {
    p_organization_id: organizationId,
    p_branch_id: branchId,
    p_business_date: businessDate,
    p_service_ids: [...new Set(serviceIds)],
  });
  return assertQuery(result, "We could not load eligible team members.");
}

export async function getAppointmentWorkspace(rawDate?: string, rawCustomerQuery?: string): Promise<AppointmentWorkspaceData> {
  const context = await requireCapability("appointment.read");
  const supabase = await createSupabaseServerClient();
  const branch = await supabase.from("branches").select("time_zone").eq("organization_id", context.organizationId)
    .eq("id", context.branchId).maybeSingle();
  if (branch.error || !branch.data) throw new AppError("internal_error", "We could not load this branch schedule.", 500);
  const timeZone = branch.data.time_zone;
  const todayDate = dateInZone(new Date(), timeZone);
  const parsed = appointmentWorkspaceSearchSchema.safeParse({ businessDate: rawDate || todayDate, customerQuery: rawCustomerQuery ?? "" });
  if (!parsed.success) throw new AppError("validation_error", "Choose a valid day and use a shorter customer search.", 400);
  const businessDate = parsed.data.businessDate;

  const appointmentsResult = await supabase.from("appointments")
    .select("id, customer_id, source, status, scheduled_start_at, scheduled_end_at, cancellation_reason, business_date")
    .eq("organization_id", context.organizationId).eq("branch_id", context.branchId).eq("business_date", businessDate)
    .order("scheduled_start_at", { ascending: true });
  const branchServicesResult = await supabase.from("branch_services")
    .select("service_id, duration_override_minutes, price_override_amount")
    .eq("organization_id", context.organizationId).eq("branch_id", context.branchId).eq("is_enabled", true);
  const canManage = hasCapability(context.role, "appointment.manage");
  const canReadCustomer = hasCapability(context.role, "customer.read");
  const customerResult = canManage && canReadCustomer
    ? await supabase.rpc("search_customers", {
      p_organization_id: context.organizationId,
      p_branch_id: context.branchId,
      p_query: parsed.data.customerQuery,
      p_status: "active",
    })
    : { data: [], error: null };

  const appointmentRows = assertQuery(appointmentsResult, "We could not load the appointment calendar.");
  const branchServices = assertQuery(branchServicesResult, "We could not load branch services.");
  const customerRows = assertQuery(customerResult, "We could not search branch customers.");
  const serviceIds = [...new Set(branchServices.map((row) => row.service_id))];
  const appointmentIds = appointmentRows.map((row) => row.id);
  const [servicesResult, appointmentServicesResult] = await Promise.all([
    serviceIds.length
      ? supabase.from("services").select("id, name, default_duration_minutes, default_price_amount, currency, buffer_minutes")
        .eq("organization_id", context.organizationId).eq("status", "active").in("id", serviceIds)
      : Promise.resolve({ data: [], error: null }),
    appointmentIds.length
      ? supabase.from("appointment_services").select("id, appointment_id, line_order, service_id, staff_id, scheduled_start_at, scheduled_end_at, duration_minutes_snapshot, buffer_minutes_snapshot, status")
        .eq("organization_id", context.organizationId).eq("branch_id", context.branchId).in("appointment_id", appointmentIds).order("line_order", { ascending: true })
      : Promise.resolve({ data: [], error: null }),
  ]);
  const services = assertQuery(servicesResult, "We could not load service details.");
  const appointmentServices = assertQuery(appointmentServicesResult, "We could not load appointment services.");
  const allServiceIds = [...new Set([...serviceIds, ...appointmentServices.map((line) => line.service_id)])];
  const [managedStaffNames, ownStaffResult, customerNamesResult] = await Promise.all([
    canManage ? queryStaffNames(supabase, context.organizationId, context.branchId, businessDate, allServiceIds)
      : Promise.resolve([] as { service_id: string; staff_id: string; staff_name: string }[]),
    !canManage && appointmentServices.some((line) => line.staff_id !== null)
      ? supabase.from("staff_profiles").select("id, display_name").eq("organization_id", context.organizationId)
        .in("id", [...new Set(appointmentServices.map((line) => line.staff_id).filter((id): id is string => id !== null))])
      : Promise.resolve({ data: [], error: null }),
    supabase.rpc("get_appointment_customer_names", {
      p_organization_id: context.organizationId,
      p_branch_id: context.branchId,
      p_business_date: businessDate,
    }),
  ]);
  const ownStaff = assertQuery(ownStaffResult, "We could not load your assigned team profile.");
  const staffNames = canManage ? managedStaffNames : ownStaff.map((staff) => ({ service_id: "", staff_id: staff.id, staff_name: staff.display_name }));
  const customerNames = assertQuery(customerNamesResult, "We could not load appointment customer names.");

  if (canReadCustomer && customerRows.length) {
    const { error } = await supabase.rpc("record_customer_access", {
      p_organization_id: context.organizationId,
      p_branch_id: context.branchId,
      p_customer_ids: [...new Set(customerRows.map((item) => item.customer_id))],
      p_access_type: "search",
    });
    if (error) throw new AppError("internal_error", "We could not record customer search access.", 500);
  }

  const serviceById = new Map(services.map((service) => [service.id, service]));
  const branchServiceById = new Map(branchServices.map((service) => [service.service_id, service]));
  const staffByService = new Map<string, Map<string, string>>();
  for (const staff of staffNames) {
    const map = staffByService.get(staff.service_id) ?? new Map<string, string>();
    map.set(staff.staff_id, staff.staff_name);
    staffByService.set(staff.service_id, map);
  }
  const serviceOptions = branchServices.flatMap((branchService) => {
    const service = serviceById.get(branchService.service_id);
    if (!service) return [];
    return [{
      id: service.id,
      name: service.name,
      durationMinutes: branchService.duration_override_minutes ?? service.default_duration_minutes,
      bufferMinutes: service.buffer_minutes,
      price: branchService.price_override_amount ?? service.default_price_amount,
      currency: service.currency,
      staff: [...(staffByService.get(service.id)?.entries() ?? [])].map(([id, name]) => ({ id, name })),
    }];
  }).sort((a, b) => a.name.localeCompare(b.name));
  const customerNameByAppointment = new Map(customerNames.map((row) => [row.appointment_id, row.customer_name]));
  const serviceNameById = new Map(services.map((service) => [service.id, service.name]));
  const staffNameById = new Map(staffNames.map((staff) => [staff.staff_id, staff.staff_name]));
  const linesByAppointment = new Map<string, typeof appointmentServices>();
  for (const line of appointmentServices) {
    const lines = linesByAppointment.get(line.appointment_id) ?? [];
    lines.push(line);
    linesByAppointment.set(line.appointment_id, lines);
  }
  const appointments: AppointmentItem[] = appointmentRows.map((appointment) => ({
    id: appointment.id,
    customerName: customerNameByAppointment.get(appointment.id) ?? "Customer",
    status: appointment.status,
    source: appointment.source,
    startsAt: appointment.scheduled_start_at,
    endsAt: appointment.scheduled_end_at,
    services: (linesByAppointment.get(appointment.id) ?? []).map((line) => ({
      id: line.id,
      name: serviceNameById.get(line.service_id) ?? "Service",
      staffId: line.staff_id,
      staffName: line.staff_id ? staffNameById.get(line.staff_id) ?? "Assigned team member" : "Awaiting assignment",
      status: line.status,
      durationMinutes: line.duration_minutes_snapshot,
      bufferMinutes: line.buffer_minutes_snapshot,
    })),
  }));

  return {
    branchName: context.branchName,
    timeZone,
    businessDate,
    customerQuery: parsed.data.customerQuery,
    customerOptions: customerRows.map((customer) => ({
      id: customer.customer_id,
      name: customer.display_name,
      contact: customer.phone ?? customer.email ?? "No contact provided",
    })),
    serviceOptions,
    appointments,
    canManage,
    canProgress: hasCapability(context.role, "appointment.service.manage"),
    previousDate: shiftDate(businessDate, -1),
    nextDate: shiftDate(businessDate, 1),
    todayDate,
  };
}

export async function getAppointmentDetail(appointmentId: string): Promise<AppointmentDetailData> {
  const parsedId = z.uuid().safeParse(appointmentId);
  if (!parsedId.success) throw new AppError("not_found", "Appointment not found.", 404);
  const context = await requireCapability("appointment.read");
  const supabase = await createSupabaseServerClient();
  const [branchResult, appointmentResult] = await Promise.all([
    supabase.from("branches").select("time_zone").eq("organization_id", context.organizationId).eq("id", context.branchId).maybeSingle(),
    supabase.from("appointments").select("id, customer_id, source, status, scheduled_start_at, scheduled_end_at, business_date, cancellation_reason")
      .eq("organization_id", context.organizationId).eq("branch_id", context.branchId).eq("id", parsedId.data).maybeSingle(),
  ]);
  if (branchResult.error || !branchResult.data) throw new AppError("internal_error", "We could not load this branch schedule.", 500);
  if (appointmentResult.error || !appointmentResult.data) throw new AppError("not_found", "Appointment not found.", 404);
  const appointment = appointmentResult.data;
  const [linesResult, namesResult, customerNamesResult] = await Promise.all([
    supabase.from("appointment_services").select("id, line_order, service_id, staff_id, scheduled_start_at, scheduled_end_at, duration_minutes_snapshot, buffer_minutes_snapshot, price_amount_snapshot, currency, status")
      .eq("organization_id", context.organizationId).eq("branch_id", context.branchId).eq("appointment_id", appointment.id).order("line_order"),
    supabase.from("services").select("id, name").eq("organization_id", context.organizationId),
    supabase.rpc("get_appointment_customer_names", {
      p_organization_id: context.organizationId,
      p_branch_id: context.branchId,
      p_business_date: appointment.business_date,
    }),
  ]);
  const lines = assertQuery(linesResult, "We could not load appointment service details.");
  const serviceRows = assertQuery(namesResult, "We could not load service details.");
  const customerNames = assertQuery(customerNamesResult, "We could not load appointment customer context.");
  const canManage = hasCapability(context.role, "appointment.manage");
  const visibleStaffNames = canManage
    ? await queryStaffNames(supabase, context.organizationId, context.branchId, appointment.business_date, [...new Set(lines.map((line) => line.service_id))])
    : assertQuery(lines.some((line) => line.staff_id !== null)
      ? await supabase.from("staff_profiles").select("id, display_name").eq("organization_id", context.organizationId)
        .in("id", [...new Set(lines.map((line) => line.staff_id).filter((id): id is string => id !== null))])
      : { data: [], error: null }, "We could not load your assigned team profile.")
      .map((staff) => ({ service_id: "", staff_id: staff.id, staff_name: staff.display_name }));
  const serviceNameById = new Map(serviceRows.map((service) => [service.id, service.name]));
  const staffNameById = new Map(visibleStaffNames.map((staff) => [staff.staff_id, staff.staff_name]));
  const timeZone = branchResult.data.time_zone;
  const dateParts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(appointment.scheduled_start_at));
  const timeParts = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(appointment.scheduled_start_at));
  const part = (type: string) => dateParts.find((value) => value.type === type)?.value ?? "";
  const timePart = (type: string) => timeParts.find((value) => value.type === type)?.value ?? "";
  const localStartDate = `${part("year")}-${part("month")}-${part("day")}`;
  const localStartTime = `${timePart("hour")}:${timePart("minute")}`;
  const appointmentItem: AppointmentItem & { businessDate: string; cancellationReason: string } = {
    id: appointment.id,
    businessDate: appointment.business_date,
    cancellationReason: appointment.cancellation_reason,
    customerName: customerNames.find((row) => row.appointment_id === appointment.id)?.customer_name ?? "Customer",
    status: appointment.status,
    source: appointment.source,
    startsAt: appointment.scheduled_start_at,
    endsAt: appointment.scheduled_end_at,
    services: lines.map((line) => ({
      id: line.id,
      name: serviceNameById.get(line.service_id) ?? "Service",
      staffId: line.staff_id,
      staffName: line.staff_id ? staffNameById.get(line.staff_id) ?? "Assigned team member" : "Awaiting assignment",
      status: line.status,
      durationMinutes: line.duration_minutes_snapshot,
      bufferMinutes: line.buffer_minutes_snapshot,
    })),
  };
  return {
    branchName: context.branchName,
    timeZone,
    appointment: appointmentItem,
    history: hasCapability(context.role, "appointment.manage")
      ? assertQuery(await supabase.from("appointment_status_events")
        .select("id, event_type, from_status, to_status, reason, occurred_at")
        .eq("organization_id", context.organizationId).eq("branch_id", context.branchId)
        .eq("appointment_id", appointment.id).order("occurred_at", { ascending: false }), "We could not load appointment history.")
        .map((event) => ({ id: event.id, eventType: event.event_type, fromStatus: event.from_status,
          toStatus: event.to_status, reason: event.reason, occurredAt: event.occurred_at }))
      : [],
    canManage: hasCapability(context.role, "appointment.manage"),
    canProgress: hasCapability(context.role, "appointment.service.manage"),
    localStartDate,
    localStartTime,
    mayMarkNoShow: appointment.status === "booked" && new Date(appointment.scheduled_start_at).getTime() <= Date.now(),
  };
}

