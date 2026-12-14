import { describe, expect, it } from "vitest";
import { calculateDashboardMetrics, type DashboardAppointment } from "@/modules/reporting/domain/dashboard-metrics";

const now = new Date("2026-12-05T10:00:00.000Z");

function appointment(id: string, status: string, source = "reception", startsAt = "2026-12-05T12:00:00.000Z"): DashboardAppointment {
  return { id, status, source, startsAt, endsAt: "2026-12-05T12:30:00.000Z", customerName: "Test customer", serviceNames: ["Test service"] };
}

describe("operational dashboard metrics", () => {
  it("counts the current business-day appointment statuses without inventing revenue", () => {
    const result = calculateDashboardMetrics([
      appointment("booked-next", "booked"),
      appointment("booked-past", "booked", "reception", "2026-12-05T09:00:00.000Z"),
      appointment("checked-in", "checked_in"),
      appointment("in-service", "in_service"),
      appointment("completed", "completed"),
      appointment("cancelled", "cancelled"),
      appointment("no-show", "no_show"),
      appointment("walk-in-completed", "completed", "walk_in"),
      appointment("walk-in-cancelled", "cancelled", "walk_in"),
      appointment("walk-in-no-show", "no_show", "walk_in"),
    ], now);

    expect(result).toMatchObject({
      appointmentsToday: 10,
      upcomingToday: 1,
      completedToday: 2,
      cancelledToday: 2,
      walkInsToday: 1,
    });
  });

  it("keeps arrivals and active services in the next-visit list, excluding past unarrived bookings", () => {
    const result = calculateDashboardMetrics([
      appointment("future", "booked"),
      appointment("past-booked", "booked", "reception", "2026-12-05T09:00:00.000Z"),
      appointment("checked-in", "checked_in", "walk_in", "2026-12-05T09:30:00.000Z"),
      appointment("in-service", "in_service", "reception", "2026-12-05T09:45:00.000Z"),
      appointment("cancelled", "cancelled"),
    ], now);

    expect(result.nextAppointments.map((item) => item.id)).toEqual(["checked-in", "in-service", "future"]);
  });
});
