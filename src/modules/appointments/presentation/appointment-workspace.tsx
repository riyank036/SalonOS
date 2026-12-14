"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Badge, Button, Card, EmptyState } from "@/components/ui/primitives";
import type { ActionState } from "@/shared/action-state";
import { formatAppointmentTime } from "./appointment-formatters";
import { createAppointmentAction } from "../application/appointment.actions";
import type { AppointmentWorkspaceData } from "../application/appointment.queries";
import styles from "./appointments.module.css";

const statusTone: Record<string, "neutral" | "green" | "amber" | "violet" | "rose" | "blue"> = {
  booked: "blue", checked_in: "amber", in_service: "violet", completed: "green", cancelled: "rose", no_show: "neutral",
  scheduled: "blue",
};

function Feedback({ state }: { state: ActionState }) {
  return state.message ? <p role={state.success ? "status" : "alert"} className={`form-message${state.success ? " form-message--success" : ""}`}>{state.message}</p> : null;
}

function CustomerSearch({ data }: { data: AppointmentWorkspaceData }) {
  return <Card className={styles.customerSearch}>
    <form action="/appointments" method="get" className={styles.customerSearchForm}>
      <input type="hidden" name="date" value={data.businessDate}/>
      <label className="field"><span>Find a customer to book</span>
        <input type="search" name="customerQuery" maxLength={120} defaultValue={data.customerQuery} placeholder="Name, phone or email"/>
      </label>
      <Button type="submit" variant="secondary">Find customer</Button>
    </form>
    <p className={styles.helper}>Up to 50 matching, active customer records are shown. <Link href="/customers">Manage customer records</Link>.</p>
  </Card>;
}

function BookingForm({ data }: { data: AppointmentWorkspaceData }) {
  const [state, action, pending] = useActionState(createAppointmentAction, {});
  const hasOptions = data.customerOptions.length > 0 && data.serviceOptions.length > 0;
  return <Card className={styles.createCard}>
    <div className="section-heading"><div><h2>Book an appointment</h2>
      <p>For {data.businessDate}. Service time and each service buffer are reserved sequentially in the branch time zone.</p></div></div>
    <CustomerSearch data={data}/>
    {hasOptions ? <form className={styles.bookingForm} action={action}>
      <input type="hidden" name="businessDate" value={data.businessDate}/>
      <label className="field"><span>Customer</span>
        <select name="customerId" defaultValue="" required>
          <option value="" disabled>Select a customer</option>
          {data.customerOptions.map((customer) => <option key={customer.id} value={customer.id}>{customer.name} — {customer.contact}</option>)}
        </select>
      </label>
      <label className="field"><span>Start time at {data.branchName}</span><input type="time" name="startTime" defaultValue="10:00" required/></label>
      <fieldset className={styles.serviceFieldset}>
        <legend>Services and team members</legend>
        <p className={styles.helper}>Choose up to ten distinct services. Eligible team members are listed; branch hours, work schedules, breaks, leave and competing bookings are checked on save.</p>
        <div className={styles.serviceOptions}>{data.serviceOptions.map((service) => <div className={styles.serviceOption} key={service.id}>
          <label className={styles.serviceChoice}>
            <input type="checkbox" name="serviceId" value={service.id} disabled={service.staff.length === 0}/>
            <span><b>{service.name}</b><small>{service.durationMinutes} min service + {service.bufferMinutes} min buffer · {service.currency} {service.price}</small></span>
          </label>
          <label className="field"><span>Team member for {service.name}</span>
            <select name={`staff-${service.id}`} defaultValue="" disabled={service.staff.length === 0}>
              <option value="">{service.staff.length ? "Choose an eligible person" : "No active eligible team member"}</option>
              {service.staff.map((staff) => <option key={staff.id} value={staff.id}>{staff.name}</option>)}
            </select>
          </label>
        </div>)}</div>
      </fieldset>
      <Feedback state={state}/>
      <Button type="submit" disabled={pending}>{pending ? "Checking schedule…" : "Book appointment"}</Button>
    </form> : <EmptyState title={data.customerOptions.length ? "No active services at this branch" : "Find an active customer first"}
      description={data.customerOptions.length
        ? "Enable a service and assign an active team member in Services before booking."
        : "Search by customer name or contact. If the record is missing, add it in Customers before booking."}/>}</Card>;
}

function AppointmentCard({ appointment, data }: { appointment: AppointmentWorkspaceData["appointments"][number]; data: AppointmentWorkspaceData }) {
  const duration = Math.max(0, Math.round((new Date(appointment.endsAt).getTime() - new Date(appointment.startsAt).getTime()) / 60_000));
  return <li>
    <Card className={styles.appointmentCard}>
      <div className={styles.appointmentTime}>
        <time dateTime={appointment.startsAt}>{formatAppointmentTime(appointment.startsAt, data.timeZone)}</time>
        <span>{duration} min reserved</span>
      </div>
      <div className={styles.appointmentDetails}>
        <div className={styles.appointmentHeading}><div><h3>{appointment.customerName}</h3>
          <p>{appointment.services.map((service) => service.name).join(" · ") || "Service details unavailable"}</p></div>
          <Badge tone={statusTone[appointment.status] ?? "neutral"}>{appointment.status.replaceAll("_", " ")}</Badge>
        </div>
        <ul className={styles.serviceSummary} aria-label="Assigned services">
          {appointment.services.map((service) => <li key={service.id}><span>{service.name}</span><span>{service.staffName}</span><Badge tone={statusTone[service.status] ?? "neutral"}>{service.status.replaceAll("_", " ")}</Badge></li>)}
        </ul>
        <Link className={styles.detailLink} href={`/appointments/${appointment.id}`}>Open appointment details <span aria-hidden="true">→</span></Link>
      </div>
    </Card>
  </li>;
}

export function AppointmentWorkspace({ data }: { data: AppointmentWorkspaceData }) {
  const dateLabel = new Intl.DateTimeFormat("en-IN", { timeZone: data.timeZone, dateStyle: "full" })
    .format(new Date(`${data.businessDate}T12:00:00Z`));
  return <div className={styles.workspace}>
    {data.canManage && <BookingForm data={data}/>}
    <section aria-labelledby="schedule-title" className={styles.scheduleSection}>
      <Card className={styles.scheduleCard}>
        <div className={styles.scheduleHeader}>
          <div><p className="eyebrow">{data.branchName}</p><h2 id="schedule-title">{dateLabel}</h2>
            <p className={styles.helper}>Times use {data.timeZone}. Appointment durations include service buffers.</p></div>
          <nav className={styles.dateNav} aria-label="Choose schedule day">
            <Link href={`/appointments?date=${data.previousDate}`} aria-label="Previous day">‹</Link>
            <Link href={`/appointments?date=${data.todayDate}`}>Today</Link>
            <Link href={`/appointments?date=${data.nextDate}`} aria-label="Next day">›</Link>
          </nav>
        </div>
        {data.appointments.length ? <ol className={styles.appointmentList}>
          {data.appointments.map((appointment) => <AppointmentCard key={appointment.id} appointment={appointment} data={data}/>)}
        </ol> : <EmptyState title="No appointments for this day" description="Bookings created for this branch and day will appear here. No sample schedule data is shown."/>}
      </Card>
    </section>
  </div>;
}
