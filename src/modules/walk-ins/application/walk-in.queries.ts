import "server-only";
import { randomUUID } from "node:crypto";
import { AppError } from "@/shared/errors";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireCapability } from "@/modules/identity-access/application/tenant-context";

type WalkInServiceOption = {
  id: string;
  name: string;
  durationMinutes: number;
  bufferMinutes: number;
  price: string;
  currency: string;
  staff: { id: string; name: string }[];
};

type WalkInQueueItem = {
  appointmentId: string;
  customerName: string;
  status: string;
  priority: number;
  queuedAt: string;
  startsAt: string;
  endsAt: string;
  services: {
    id: string;
    serviceId: string;
    name: string;
    staffId: string | null;
    staffName: string;
    status: string;
    durationMinutes: number;
    bufferMinutes: number;
    eligibleStaff: { id: string; name: string }[];
  }[];
};

export type WalkInWorkspaceData = {
  branchName: string;
  timeZone: string;
  businessDate: string;
  idempotencyKey: string;
  customerOptions: { id: string; name: string }[];
  serviceOptions: WalkInServiceOption[];
  queue: WalkInQueueItem[];
};

function businessDateInZone(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const part = (type: string) => parts.find((value) => value.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function assertQuery<T>(result: { data: T | null; error: { message: string } | null }, message: string): T {
  if (result.error || result.data === null) throw new AppError("internal_error", message, 500);
  return result.data;
}

export async function getWalkInWorkspace(): Promise<WalkInWorkspaceData> {
  const context = await requireCapability("appointment.manage");
  const supabase = await createSupabaseServerClient();
  const branchResult = await supabase.from("branches").select("time_zone")
    .eq("organization_id", context.organizationId).eq("id", context.branchId).maybeSingle();
  if (branchResult.error || !branchResult.data) throw new AppError("internal_error", "We could not load this branch.", 500);
  const timeZone = branchResult.data.time_zone;
  const businessDate = businessDateInZone(new Date(), timeZone);

  const [customersResult, branchServicesResult, queueResult] = await Promise.all([
    supabase.rpc("search_customers", {
      p_organization_id: context.organizationId,
      p_branch_id: context.branchId,
      p_query: "",
      p_status: "active",
    }),
    supabase.from("branch_services").select("service_id, duration_override_minutes, price_override_amount")
      .eq("organization_id", context.organizationId).eq("branch_id", context.branchId).eq("is_enabled", true),
    supabase.from("walk_in_queue_entries").select("appointment_id, priority, status, queued_at")
      .eq("organization_id", context.organizationId).eq("branch_id", context.branchId)
      .in("status", ["waiting", "assigned", "in_service"])
      .order("priority", { ascending: false }).order("queued_at", { ascending: true }),
  ]);
  const customerRows = assertQuery(customersResult, "We could not load customers for this branch.");
  const branchServices = assertQuery(branchServicesResult, "We could not load services at this branch.");
  const queueEntries = assertQuery(queueResult, "We could not load the walk-in queue.");
  if (customerRows.length) {
    const { error } = await supabase.rpc("record_customer_access", {
      p_organization_id: context.organizationId,
      p_branch_id: context.branchId,
      p_customer_ids: [...new Set(customerRows.map((customer) => customer.customer_id))],
      p_access_type: "search",
    });
    if (error) throw new AppError("internal_error", "We could not record customer search access.", 500);
  }

  const branchServiceIds = [...new Set(branchServices.map((row) => row.service_id))];
  const serviceIdsInQueue = new Set<string>();
  let appointmentRows: { id: string; customer_id: string; status: string; scheduled_start_at: string; scheduled_end_at: string; business_date: string }[] = [];
  let lineRows: { id: string; appointment_id: string; line_order: number; service_id: string; staff_id: string | null; duration_minutes_snapshot: number; buffer_minutes_snapshot: number; status: string }[] = [];
  if (queueEntries.length) {
    const ids = queueEntries.map((entry) => entry.appointment_id);
    const [appointmentsResult, linesResult] = await Promise.all([
      supabase.from("appointments").select("id, customer_id, status, scheduled_start_at, scheduled_end_at, business_date")
        .eq("organization_id", context.organizationId).eq("branch_id", context.branchId)
        .eq("source", "walk_in").in("id", ids).in("status", ["checked_in", "in_service"]),
      supabase.from("appointment_services").select("id, appointment_id, line_order, service_id, staff_id, duration_minutes_snapshot, buffer_minutes_snapshot, status")
        .eq("organization_id", context.organizationId).eq("branch_id", context.branchId)
        .in("appointment_id", ids).order("line_order", { ascending: true }),
    ]);
    appointmentRows = assertQuery(appointmentsResult, "We could not load queued walk-ins.");
    lineRows = assertQuery(linesResult, "We could not load walk-in services.");
    for (const line of lineRows) serviceIdsInQueue.add(line.service_id);
  }
  const serviceIds = [...new Set([...branchServiceIds, ...serviceIdsInQueue])];
  const [servicesResult, eligibleStaffResult] = await Promise.all([
    serviceIds.length
      ? supabase.from("services").select("id, name, default_duration_minutes, default_price_amount, currency, buffer_minutes")
        .eq("organization_id", context.organizationId).in("id", serviceIds)
      : Promise.resolve({ data: [], error: null }),
    branchServiceIds.length
      ? supabase.rpc("list_eligible_appointment_staff", {
        p_organization_id: context.organizationId,
        p_branch_id: context.branchId,
        p_business_date: businessDate,
        p_service_ids: branchServiceIds,
      })
      : Promise.resolve({ data: [], error: null }),
  ]);
  const services = assertQuery(servicesResult, "We could not load service details.");
  const eligibleStaff = assertQuery(eligibleStaffResult, "We could not load eligible team members.");
  const staffIds = [...new Set(lineRows.map((line) => line.staff_id).filter((id): id is string => id !== null))];
  const assignedStaffResult = staffIds.length
    ? await supabase.from("staff_profiles").select("id, display_name").eq("organization_id", context.organizationId).in("id", staffIds)
    : { data: [], error: null };
  const assignedStaff = assertQuery(assignedStaffResult, "We could not load assigned team members.");

  const serviceById = new Map(services.map((service) => [service.id, service]));
  const staffByService = new Map<string, Map<string, string>>();
  for (const staff of eligibleStaff) {
    const serviceStaff = staffByService.get(staff.service_id) ?? new Map<string, string>();
    serviceStaff.set(staff.staff_id, staff.staff_name);
    staffByService.set(staff.service_id, serviceStaff);
  }
  const serviceOptions = branchServices.flatMap((branchService) => {
    const service = serviceById.get(branchService.service_id);
    if (!service) return [];
    return [{
      id: service.id,
      name: service.name,
      durationMinutes: branchService.duration_override_minutes ?? service.default_duration_minutes,
      bufferMinutes: service.buffer_minutes,
      price: String(branchService.price_override_amount ?? service.default_price_amount),
      currency: service.currency,
      staff: [...(staffByService.get(service.id)?.entries() ?? [])].map(([id, name]) => ({ id, name })),
    }];
  }).sort((left, right) => left.name.localeCompare(right.name));
  const serviceNameById = new Map(services.map((service) => [service.id, service.name]));
  const staffNameById = new Map(assignedStaff.map((staff) => [staff.id, staff.display_name]));
  for (const staff of eligibleStaff) staffNameById.set(staff.staff_id, staff.staff_name);

  const appointmentById = new Map(appointmentRows.map((appointment) => [appointment.id, appointment]));
  const visibleEntries = queueEntries.filter((entry) => appointmentById.has(entry.appointment_id));
  const businessDates = [...new Set(visibleEntries.map((entry) => appointmentById.get(entry.appointment_id)!.business_date))];
  const customerNames = await Promise.all(businessDates.map((date) => supabase.rpc("get_appointment_customer_names", {
    p_organization_id: context.organizationId,
    p_branch_id: context.branchId,
    p_business_date: date,
  })));
  const customerNameByAppointment = new Map(customerNames.flatMap((result) =>
    assertQuery(result, "We could not load walk-in customer names.").map((row) => [row.appointment_id, row.customer_name] as const)));
  const linesByAppointment = new Map<string, typeof lineRows>();
  for (const line of lineRows) {
    const lines = linesByAppointment.get(line.appointment_id) ?? [];
    lines.push(line);
    linesByAppointment.set(line.appointment_id, lines);
  }

  return {
    branchName: context.branchName,
    timeZone,
    businessDate,
    idempotencyKey: randomUUID(),
    customerOptions: customerRows.map((customer) => ({ id: customer.customer_id, name: customer.display_name })),
    serviceOptions,
    queue: visibleEntries.map((entry) => {
      const appointment = appointmentById.get(entry.appointment_id)!;
      const servicesForVisit = linesByAppointment.get(entry.appointment_id) ?? [];
      return {
        appointmentId: appointment.id,
        customerName: customerNameByAppointment.get(appointment.id) ?? "Customer",
        status: entry.status,
        priority: entry.priority,
        queuedAt: entry.queued_at,
        startsAt: appointment.scheduled_start_at,
        endsAt: appointment.scheduled_end_at,
        services: servicesForVisit.map((line) => ({
          id: line.id,
          serviceId: line.service_id,
          name: serviceNameById.get(line.service_id) ?? "Service",
          staffId: line.staff_id,
          staffName: line.staff_id ? staffNameById.get(line.staff_id) ?? "Assigned team member" : "Awaiting assignment",
          status: line.status,
          durationMinutes: line.duration_minutes_snapshot,
          bufferMinutes: line.buffer_minutes_snapshot,
          eligibleStaff: serviceOptions.find((service) => service.id === line.service_id)?.staff ?? [],
        })),
      };
    }),
  };
}
