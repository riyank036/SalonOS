export type DashboardAppointment = {
  id: string;
  status: string;
  source: string;
  startsAt: string;
  endsAt: string;
  customerName: string;
  serviceNames: string[];
};

export function calculateDashboardMetrics(appointments: DashboardAppointment[], now: Date) {
  const nowAt = now.getTime();
  return {
    appointmentsToday: appointments.length,
    upcomingToday: appointments.filter((appointment) =>
      appointment.status === "booked" && new Date(appointment.startsAt).getTime() >= nowAt,
    ).length,
    completedToday: appointments.filter((appointment) => appointment.status === "completed").length,
    cancelledToday: appointments.filter((appointment) => appointment.status === "cancelled").length,
    walkInsToday: appointments.filter((appointment) =>
      appointment.source === "walk_in" && appointment.status !== "cancelled" && appointment.status !== "no_show",
    ).length,
    nextAppointments: appointments
      .filter((appointment) => appointment.status === "checked_in" || appointment.status === "in_service"
        || (appointment.status === "booked" && new Date(appointment.startsAt).getTime() >= nowAt))
      .sort((first, second) => first.startsAt.localeCompare(second.startsAt))
      .slice(0, 8),
  };
}
