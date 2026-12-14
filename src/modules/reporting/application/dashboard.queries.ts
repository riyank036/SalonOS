import "server-only";
import { AppError } from "@/shared/errors";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireCapability } from "@/modules/identity-access/application/tenant-context";
import { calculateDashboardMetrics, type DashboardAppointment } from "../domain/dashboard-metrics";

function dateInZone(date: Date, timeZone: string) {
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

export async function getOperationalDashboard() {
  const context = await requireCapability("appointment.manage");
  const supabase = await createSupabaseServerClient();
  const branchResult = await supabase.from("branches").select("time_zone")
    .eq("organization_id", context.organizationId).eq("id", context.branchId).maybeSingle();
  if (branchResult.error || !branchResult.data) {
    throw new AppError("internal_error", "We could not load this branch's dashboard.", 500);
  }

  const now = new Date();
  const businessDate = dateInZone(now, branchResult.data.time_zone);
  const appointmentsResult = await supabase.from("appointments")
    .select("id, status, source, scheduled_start_at, scheduled_end_at")
    .eq("organization_id", context.organizationId)
    .eq("branch_id", context.branchId)
    .eq("business_date", businessDate)
    .order("scheduled_start_at", { ascending: true });
  const appointmentRows = assertQuery(appointmentsResult, "We could not load today's appointments.");
  const appointmentIds = appointmentRows.map((appointment) => appointment.id);

  const [serviceLinesResult, customerNamesResult, staffAvailabilityResult] = await Promise.all([
    appointmentIds.length
      ? supabase.from("appointment_services").select("appointment_id, service_id, line_order")
        .eq("organization_id", context.organizationId).eq("branch_id", context.branchId)
        .in("appointment_id", appointmentIds).order("line_order", { ascending: true })
      : Promise.resolve({ data: [], error: null }),
    supabase.rpc("get_appointment_customer_names", {
      p_organization_id: context.organizationId,
      p_branch_id: context.branchId,
      p_business_date: businessDate,
    }),
    supabase.rpc("get_branch_staff_availability", {
      p_organization_id: context.organizationId,
      p_branch_id: context.branchId,
      p_at: now.toISOString(),
    }),
  ]);

  const serviceLines = assertQuery(serviceLinesResult, "We could not load today's appointment services.");
  const customerNames = assertQuery(customerNamesResult, "We could not load appointment customer names.");
  const availabilityRows = assertQuery(staffAvailabilityResult, "We could not load current staff availability.");
  const availability = availabilityRows[0];
  if (!availability) throw new AppError("internal_error", "We could not load current staff availability.", 500);

  const serviceIds = [...new Set(serviceLines.map((line) => line.service_id))];
  const serviceResult = serviceIds.length
    ? await supabase.from("services").select("id, name")
      .eq("organization_id", context.organizationId).in("id", serviceIds)
    : { data: [], error: null };
  const services = assertQuery(serviceResult, "We could not load appointment service names.");

  const customerNameByAppointment = new Map(customerNames.map((row) => [row.appointment_id, row.customer_name]));
  const serviceNameById = new Map(services.map((service) => [service.id, service.name]));
  const serviceNamesByAppointment = new Map<string, string[]>();
  for (const line of serviceLines) {
    const names = serviceNamesByAppointment.get(line.appointment_id) ?? [];
    const name = serviceNameById.get(line.service_id);
    if (name) names.push(name);
    serviceNamesByAppointment.set(line.appointment_id, names);
  }

  const appointments: DashboardAppointment[] = appointmentRows.map((appointment) => ({
    id: appointment.id,
    status: appointment.status,
    source: appointment.source,
    startsAt: appointment.scheduled_start_at,
    endsAt: appointment.scheduled_end_at,
    customerName: customerNameByAppointment.get(appointment.id) ?? "Customer name unavailable",
    serviceNames: serviceNamesByAppointment.get(appointment.id) ?? [],
  }));

  return {
    branchName: context.branchName,
    timeZone: branchResult.data.time_zone,
    businessDate,
    updatedAt: now.toISOString(),
    ...calculateDashboardMetrics(appointments, now),
    staffAvailability: {
      onShift: availability.on_shift_count,
      available: availability.available_count,
      busy: availability.on_shift_count - availability.available_count,
    },
  };
}
