"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Badge, Button, Card } from "@/components/ui/primitives";
import type { ActionState } from "@/shared/action-state";
import {
  cancelAppointmentAction,
  checkInAppointmentAction,
  completeAppointmentServiceAction,
  markAppointmentNoShowAction,
  rescheduleAppointmentAction,
  startAppointmentServiceAction,
} from "../application/appointment.actions";
import { formatAppointmentDateTime } from "./appointment-formatters";
import type { AppointmentDetailData } from "../application/appointment.queries";
import styles from "./appointments.module.css";

const statusTone: Record<string, "neutral" | "green" | "amber" | "violet" | "rose" | "blue"> = {
  booked: "blue", checked_in: "amber", in_service: "violet", completed: "green", cancelled: "rose", no_show: "neutral",
  scheduled: "blue",
};

function Feedback({ state }: { state: ActionState }) {
  return state.message ? <p role={state.success ? "status" : "alert"} className={`form-message${state.success ? " form-message--success" : ""}`}>{state.message}</p> : null;
}

function AppointmentActionForm({
  appointmentId,
  action,
  label,
  successMessage,
}: {
  appointmentId: string;
  action: (previous: ActionState, formData: FormData) => Promise<ActionState>;
  label: string;
  successMessage: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return <form action={formAction} className={styles.actionForm}>
    <input type="hidden" name="appointmentId" value={appointmentId}/>
    <Feedback state={state}/>
    <Button type="submit" disabled={pending}>{pending ? "Saving…" : label}</Button>
    {state.success && <span className={styles.srOnly}>{successMessage}</span>}
  </form>;
}

function AppointmentServiceAction({
  appointmentId,
  service,
}: {
  appointmentId: string;
  service: AppointmentDetailData["appointment"]["services"][number];
}) {
  const action = service.status === "in_service" ? completeAppointmentServiceAction : startAppointmentServiceAction;
  const [state, formAction, pending] = useActionState(action, {});
  if (service.staffId === null || (service.status !== "scheduled" && service.status !== "in_service")) return null;
  return <form className={styles.serviceAction} action={formAction}>
    <input type="hidden" name="appointmentId" value={appointmentId}/>
    <input type="hidden" name="appointmentServiceId" value={service.id}/>
    <Feedback state={state}/>
    <Button type="submit" variant={service.status === "in_service" ? "primary" : "secondary"} disabled={pending}>
      {pending ? "Saving…" : service.status === "in_service" ? "Complete service" : "Start service"}
    </Button>
  </form>;
}

function StatusActions({ data }: { data: AppointmentDetailData }) {
  const appointment = data.appointment;
  const [rescheduleState, rescheduleAction, rescheduling] = useActionState(rescheduleAppointmentAction, {});
  const [cancelState, cancelAction, cancelling] = useActionState(cancelAppointmentAction, {});
  const canCancel = data.canManage && ["booked", "checked_in"].includes(appointment.status);
  const canReschedule = data.canManage && appointment.status === "booked";
  const canCheckIn = data.canManage && appointment.status === "booked";
  const canMarkNoShow = data.canManage && data.mayMarkNoShow;
  if (!canCancel && !canReschedule && !canCheckIn && !canMarkNoShow) return null;
  return <Card className={styles.actionsCard}>
    <div className="section-heading"><div><h2>Appointment actions</h2><p>Each change is checked again on the server and recorded in the appointment history.</p></div></div>
    {canCheckIn && <AppointmentActionForm appointmentId={appointment.id} action={checkInAppointmentAction} label="Check in customer" successMessage="Customer checked in."/>}
    {canMarkNoShow && <AppointmentActionForm appointmentId={appointment.id} action={markAppointmentNoShowAction} label="Mark no-show" successMessage="Appointment marked no-show."/>}
    {canReschedule && <form className={styles.actionGrid} action={rescheduleAction}>
      <input type="hidden" name="appointmentId" value={appointment.id}/>
      <label className="field"><span>New date</span><input type="date" name="businessDate" defaultValue={data.localStartDate} required/></label>
      <label className="field"><span>New start time</span><input type="time" name="startTime" defaultValue={data.localStartTime} required/></label>
      <label className="field"><span>Reason <small>Optional</small></span><input name="reason" maxLength={300}/></label>
      <Feedback state={rescheduleState}/>
      <Button variant="secondary" type="submit" disabled={rescheduling}>{rescheduling ? "Checking availability…" : "Reschedule appointment"}</Button>
    </form>}
    {canCancel && <form className={styles.actionGrid} action={cancelAction}>
      <input type="hidden" name="appointmentId" value={appointment.id}/>
      <label className="field"><span>Cancellation reason</span><input name="reason" minLength={3} maxLength={300} required/></label>
      <Feedback state={cancelState}/>
      <Button variant="danger" type="submit" disabled={cancelling}>{cancelling ? "Cancelling…" : "Cancel appointment"}</Button>
    </form>}
  </Card>;
}

export function AppointmentDetail({ data }: { data: AppointmentDetailData }) {
  const appointment = data.appointment;
  const timeRange = `${formatAppointmentDateTime(appointment.startsAt, data.timeZone)} – ${new Intl.DateTimeFormat("en-IN", {
    timeZone: data.timeZone, hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(new Date(appointment.endsAt))}`;
  return <div className={styles.detailPage}>
    <Link className={styles.backLink} href={`/appointments?date=${appointment.businessDate}`}>← Back to {data.branchName} schedule</Link>
    <Card className={styles.detailSummary}>
      <div className={styles.detailHeading}><div><p className="eyebrow">{data.branchName} · {appointment.source.replaceAll("_", " ")}</p>
        <h2>{appointment.customerName}</h2><p>{timeRange} · {data.timeZone}</p></div>
        <Badge tone={statusTone[appointment.status] ?? "neutral"}>{appointment.status.replaceAll("_", " ")}</Badge>
      </div>
      {appointment.status === "cancelled" && <p className={styles.reason}><b>Cancellation reason:</b> {appointment.cancellationReason}</p>}
      <div className={styles.lineList}>
        {appointment.services.map((service, index) => <article className={styles.serviceLine} key={service.id}>
          <div><p className="eyebrow">Service {index + 1}</p><h3>{service.name}</h3>
            <p>{service.durationMinutes} min service + {service.bufferMinutes} min buffer · {service.staffName}</p></div>
          <Badge tone={statusTone[service.status] ?? "neutral"}>{service.status.replaceAll("_", " ")}</Badge>
          {data.canProgress && appointment.status !== "cancelled" && appointment.status !== "no_show" && appointment.status !== "completed"
            && <AppointmentServiceAction appointmentId={appointment.id} service={service}/>}
        </article>)}
      </div>
      {appointment.services.length > 1 && <p className={styles.helper}>Services run sequentially. The next service starts after the current service and its buffer.</p>}
    </Card>

    <StatusActions data={data}/>

    {data.canManage && <Card className={styles.historyCard}>
      <div className="section-heading"><div><h2>Appointment history</h2><p>Lifecycle and timing changes recorded by the system.</p></div></div>
      {data.history.length ? <ol className={styles.historyList}>{data.history.map((event) => <li key={event.id}>
        <span><b>{event.eventType.replaceAll("_", " ")}</b>{event.reason && <small>{event.reason}</small>}</span>
        <time dateTime={event.occurredAt}>{formatAppointmentDateTime(event.occurredAt, data.timeZone)}</time>
      </li>)}</ol> : <p className={styles.helper}>No status changes have been recorded yet.</p>}
    </Card>}
  </div>;
}
