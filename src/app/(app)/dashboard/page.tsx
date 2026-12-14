import Link from "next/link";
import { Badge, Card, EmptyState, MetricCard } from "@/components/ui/primitives";
import { PageHeader } from "@/components/shell/app-shell";
import { getOperationalDashboard } from "@/modules/reporting/application/dashboard.queries";
import styles from "@/modules/reporting/presentation/dashboard.module.css";

function formatBusinessDate(date: string) {
  return new Intl.DateTimeFormat("en-IN", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" })
    .format(new Date(`${date}T12:00:00.000Z`));
}

function formatTime(date: string, timeZone: string) {
  return new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", timeZone }).format(new Date(date));
}

function appointmentStatus(status: string): { label: string; tone: "blue" | "amber" | "violet" } {
  if (status === "checked_in") return { label: "Checked in", tone: "amber" };
  if (status === "in_service") return { label: "In service", tone: "violet" };
  return { label: "Booked", tone: "blue" };
}

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "?";
}

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const data = await getOperationalDashboard();
  const metrics = [
    { label: "Appointments today", value: String(data.appointmentsToday), change: "All recorded statuses", tone: "violet" as const },
    { label: "Upcoming today", value: String(data.upcomingToday), change: "Booked visits still to come", tone: "blue" as const },
    { label: "Completed today", value: String(data.completedToday), change: "Completed appointments", tone: "green" as const },
    { label: "Cancellations today", value: String(data.cancelledToday), change: "Cancelled appointments", tone: "amber" as const },
    { label: "Walk-ins today", value: String(data.walkInsToday), change: "Excludes cancelled and no-show", tone: "violet" as const },
  ];

  return <div className={`page ${styles.dashboard}`}>
    <PageHeader eyebrow={formatBusinessDate(data.businessDate)} title={`Today at ${data.branchName}`}
      description="Current branch activity from appointment, walk-in, and staff schedule records."/>

    <div className={styles.metricGrid} aria-label="Today's operational metrics">
      {metrics.map((metric) => <MetricCard key={metric.label} {...metric}/>) }
    </div>

    <div className={styles.contentGrid}>
      <Card className={styles.sectionCard}>
        <div className={styles.sectionHeading}>
          <div><h2>Next on the schedule</h2><p>Upcoming visits and customers already being served</p></div>
          <Link className={styles.textLink} href="/appointments">Open appointments</Link>
        </div>
        {data.nextAppointments.length ? <ol className={styles.scheduleList} aria-label="Upcoming appointments">
          {data.nextAppointments.map((appointment) => {
            const status = appointmentStatus(appointment.status);
            const serviceSummary = appointment.serviceNames.join(" · ") || "Service details unavailable";
            return <li className={styles.scheduleRow} key={appointment.id}>
              <time className={styles.time} dateTime={appointment.startsAt}>{formatTime(appointment.startsAt, data.timeZone)}</time>
              <div className={styles.visit}>
                <span className={styles.personDot} aria-hidden="true">{initials(appointment.customerName)}</span>
                <span className={styles.visitDetails}>
                  <strong>{appointment.customerName}</strong>
                  <span>{appointment.source === "walk_in" ? "Walk-in" : "Appointment"} · {serviceSummary}</span>
                </span>
              </div>
              <Badge tone={status.tone}><span className={styles.status}>{status.label}</span></Badge>
            </li>;
          })}
        </ol> : <EmptyState title="No more visits scheduled today" description="New bookings and arrivals will appear here once recorded."/>}
      </Card>

      <Card className={styles.availabilityCard}>
        <div className={styles.sectionHeading}>
          <div><h2>Team availability</h2><p>Based on the current branch and staff schedules</p></div>
        </div>
        <strong className={styles.availabilityValue}>{data.staffAvailability.available}</strong>
        <p className={styles.availabilityLabel}>staff available now</p>
        <div className={styles.availabilitySummary}>
          <span>On shift now <b>{data.staffAvailability.onShift}</b></span>
          <span>In an active appointment <b>{data.staffAvailability.busy}</b></span>
        </div>
      </Card>
    </div>
  </div>;
}
