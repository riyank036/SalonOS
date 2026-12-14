"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Badge, Button, Card, EmptyState } from "@/components/ui/primitives";
import type { ActionState } from "@/shared/action-state";
import { assignWalkInQueueStaffAction, createWalkInAction } from "../application/walk-in.actions";
import type { WalkInWorkspaceData } from "../application/walk-in.queries";
import styles from "./walk-ins.module.css";

const queueTone: Record<string, "neutral" | "green" | "amber" | "violet" | "rose" | "blue"> = {
  waiting: "amber", assigned: "blue", in_service: "violet", completed: "green", cancelled: "rose", no_show: "neutral",
};

function Feedback({ state }: { state: ActionState }) {
  return state.message
    ? <p role={state.success ? "status" : "alert"} className={`form-message${state.success ? " form-message--success" : ""}`}>{state.message}</p>
    : null;
}

function CreateWalkIn({ data }: { data: WalkInWorkspaceData }) {
  const [state, action, pending] = useActionState(createWalkInAction, {});
  const canCreate = data.customerOptions.length > 0 && data.serviceOptions.length > 0;
  return <Card className={styles.createCard}>
    <div className="section-heading"><div><h2>Start a walk-in</h2>
      <p>Confirm an available team assignment now or put the selected services in the waiting queue.</p></div></div>
    {!canCreate ? <div className={styles.queueEmpty}><EmptyState
      title={data.customerOptions.length ? "No active services at this branch" : "Find or add a customer first"}
      description={data.customerOptions.length
        ? "Enable a service and assign an eligible team member in Services before confirming a walk-in."
        : "Search existing customer records or add a new customer before confirming a walk-in."}/>
      <Link className={styles.detailLink} href={data.customerOptions.length ? "/services" : "/customers"}>
        {data.customerOptions.length ? "Manage services" : "Open customer records"} →
      </Link>
    </div> : <form className={styles.form} action={action}>
      <input type="hidden" name="idempotencyKey" value={data.idempotencyKey}/>
      <label className={`field ${styles.customerField}`}><span>Customer</span>
        <select name="customerId" defaultValue="" required>
          <option value="" disabled>Select a customer</option>
          {data.customerOptions.map((customer) => <option key={customer.id} value={customer.id}>{customer.name}</option>)}
        </select>
      </label>
      <fieldset className="field">
        <legend>Services and team members</legend>
        <p className={styles.helper}>Estimates include the service buffer. Staff schedules, breaks, leave, branch hours and competing bookings are checked again when you confirm or assign a team member.</p>
        <div className={styles.serviceList}>{data.serviceOptions.map((service) => <div className={styles.serviceOption} key={service.id}>
          <label className={styles.serviceChoice}>
            <input type="checkbox" name="serviceId" value={service.id}/>
            <span><b>{service.name}</b><small>{service.durationMinutes} min + {service.bufferMinutes} min buffer · {service.currency} {service.price}</small></span>
          </label>
          <label className="field"><span>Team member for {service.name}</span>
            <select name={`staff-${service.id}`} defaultValue="" disabled={service.staff.length === 0}>
              <option value="">{service.staff.length ? "Choose an eligible person" : "No eligible team member"}</option>
              {service.staff.map((staff) => <option key={staff.id} value={staff.id}>{staff.name}</option>)}
            </select>
          </label>
        </div>)}</div>
      </fieldset>
      <Feedback state={state}/>
      <div className={styles.formActions}>
        <Button type="submit" name="mode" value="assign" disabled={pending}>{pending ? "Confirming…" : "Confirm with selected staff"}</Button>
        <Button type="submit" name="mode" value="queue" variant="secondary" formNoValidate disabled={pending}>
          {pending ? "Saving…" : "Add without staff to queue"}
        </Button>
      </div>
    </form>}
  </Card>;
}

function AssignQueueEntry({ data, appointmentId }: { data: WalkInWorkspaceData; appointmentId: string }) {
  const [state, action, pending] = useActionState(assignWalkInQueueStaffAction, {});
  return <form className={styles.assignment} action={action}>
    <input type="hidden" name="appointmentId" value={appointmentId}/>
    <div className={styles.assignmentServices}>{data.queue.find((entry) => entry.appointmentId === appointmentId)?.services.map((service) => <div className={styles.assignmentService} key={service.id}>
      <input type="hidden" name="serviceId" value={service.serviceId}/>
      <span>{service.name}</span>
      <label className="field"><span>Assign team member for {service.name}</span>
        <select name={`staff-${service.serviceId}`} defaultValue="" required disabled={service.eligibleStaff.length === 0}>
          <option value="">{service.eligibleStaff.length ? "Choose an eligible person" : "No eligible person at this branch"}</option>
          {service.eligibleStaff.map((staff) => <option key={staff.id} value={staff.id}>{staff.name}</option>)}
        </select>
      </label>
    </div>)}</div>
    <Feedback state={state}/>
    <Button type="submit" variant="secondary" disabled={pending}>{pending ? "Checking availability…" : "Assign team and reserve time"}</Button>
  </form>;
}

function Queue({ data }: { data: WalkInWorkspaceData }) {
  return <Card className={styles.queueCard}>
    <div className="section-heading"><div><h2>Waiting and in-service</h2>
      <p>Ordered by priority and arrival time. Team assignments reserve staff time before service starts.</p></div>
      <Badge tone="neutral">{data.queue.length} active</Badge></div>
    {data.queue.length ? <ol className={styles.queueList}>{data.queue.map((entry, index) => {
      const duration = entry.services.reduce((total, service) => total + service.durationMinutes + service.bufferMinutes, 0);
      return <li className={styles.queueEntry} key={entry.appointmentId}>
        <div className={styles.entryHeader}><div><h3>{index + 1}. {entry.customerName}</h3>
          <p>Arrived {new Intl.DateTimeFormat("en-IN", { timeZone: data.timeZone, dateStyle: "medium", timeStyle: "short" }).format(new Date(entry.queuedAt))} · about {duration} min reserved</p></div>
          <Badge tone={queueTone[entry.status] ?? "neutral"}>{entry.status.replaceAll("_", " ")}</Badge></div>
        <ul className={styles.queueServices}>{entry.services.map((service) => <li className={styles.queueService} key={service.id}>
          <span>{service.name}</span><Badge tone={queueTone[service.status] ?? "neutral"}>{service.status.replaceAll("_", " ")}</Badge>
          <small>{service.staffName} · {service.durationMinutes} min + {service.bufferMinutes} min buffer</small>
        </li>)}</ul>
        {entry.status === "waiting" && <AssignQueueEntry data={data} appointmentId={entry.appointmentId}/>}
        <Link className={styles.detailLink} href={`/appointments/${entry.appointmentId}`}>Open appointment details →</Link>
      </li>;
    })}</ol> : <div className={styles.queueEmpty}><EmptyState title="No one is waiting" description="Confirmed walk-ins appear here until their service is complete or the visit is cancelled."/></div>}
  </Card>;
}

export function WalkInWorkspace({ data }: { data: WalkInWorkspaceData }) {
  return <div className={styles.workspace}>
    <CreateWalkIn data={data}/>
    <Queue data={data}/>
  </div>;
}
