"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Badge, Button, Card, EmptyState } from "@/components/ui/primitives";
import type { ActionState } from "@/shared/action-state";
import { addCustomerNoteAction, recordCustomerConsentAction, updateCustomerAction } from "../application/customer.actions";
import type { CustomerDetailData } from "../application/customer.queries";
import styles from "./customer-workspace.module.css";

function Feedback({ state }: { state: ActionState }) {
  return state.message
    ? <p className={"form-message" + (state.success ? " form-message--success" : "")} role={state.success ? "status" : "alert"}>{state.message}</p>
    : null;
}

function dateTime(value: string, timeZone: string) {
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone }).format(new Date(value));
}

function CustomerProfileForm({ data }: { data: CustomerDetailData }) {
  const [state, action, pending] = useActionState(updateCustomerAction, {});
  return <Card>
    <div className="section-heading"><div><h2>Profile and preferences</h2><p>Contact identity is shared across branches where an organization admin has linked the customer.</p></div></div>
    <form className={styles.detailForm} action={action}>
      <input type="hidden" name="customerId" value={data.customer.id}/>
      <label className="field"><span>Customer name</span><input name="displayName" defaultValue={data.customer.displayName} required minLength={2} maxLength={120}/></label>
      <label className="field"><span>Phone number</span><input name="phone" type="tel" defaultValue={data.customer.phone ?? ""} maxLength={30} autoComplete="tel"/></label>
      <label className="field"><span>Email address</span><input name="email" type="email" defaultValue={data.customer.email ?? ""} maxLength={254} autoComplete="email"/></label>
      <label className="field"><span>Preferred contact channel</span><select name="preferredContactChannel" defaultValue={data.preferredContactChannel}>
        <option value="none">No preference recorded</option>
        <option value="phone" disabled={!data.customer.phone}>Phone</option>
        <option value="email" disabled={!data.customer.email}>Email</option>
        <option value="whatsapp" disabled={!data.customer.phone}>WhatsApp</option>
      </select></label>
      {data.canManageStaffPreference && <label className="field"><span>Preferred team member <small>Optional</small></span><select name="preferredStaffId" defaultValue={data.staffOptions.some((staff) => staff.id === data.preferredStaffId) ? data.preferredStaffId ?? "none" : "none"}>
        <option value="none">No preference</option>{data.staffOptions.map((staff) => <option key={staff.id} value={staff.id}>{staff.name}</option>)}
      </select></label>}
      <label className="field"><span>Record status</span><select name="status" defaultValue={data.customer.status}><option value="active">Active</option><option value="inactive">Inactive</option></select></label>
      <p className={styles.helper}>To remove a contact address used by the preferred channel, change the preference first. Do not store sensitive medical or payment details in notes.</p>
      <Feedback state={state}/>
      <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save profile"}</Button>
    </form>
  </Card>;
}

function NotePanel({ data }: { data: CustomerDetailData }) {
  const [state, action, pending] = useActionState(addCustomerNoteAction, {});
  return <Card>
    <div className="section-heading"><div><h2>Branch notes</h2><p>Visible to authorized customer managers at this branch. Keep notes useful and non-sensitive.</p></div></div>
    {data.canManage && <details className={styles.noteDetails}>
      <summary>Add a note</summary>
      <form className={styles.detailForm} action={action}>
        <input type="hidden" name="customerId" value={data.customer.id}/>
        <label className="field"><span>Note type</span><select name="noteType"><option value="preference">Preference</option><option value="service">Service note</option><option value="general">General</option></select></label>
        <label className="field"><span>Note</span><textarea name="content" rows={3} maxLength={1000} required placeholder="For example: prefers a quiet appointment."/></label>
        <p className={styles.helper}>Do not include medical, payment, or other sensitive personal information.</p>
        <Feedback state={state}/><Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save note"}</Button>
      </form>
    </details>}
    {data.notes.length ? <ul className={styles.noteList}>{data.notes.map((note) => <li key={note.id}>
      <div className={styles.noteMeta}><Badge tone={note.type === "preference" ? "violet" : "neutral"}>{note.type}</Badge><span>{note.branchName}</span><time dateTime={note.createdAt}>{dateTime(note.createdAt, data.timeZone)}</time></div>
      <p>{note.content}</p>
    </li>)}</ul> : <EmptyState title="No notes recorded" description="Branch-specific preferences or service notes will appear here after an authorized team member adds them."/>}
  </Card>;
}

function currentConsents(data: CustomerDetailData) {
  const latest = new Map<string, CustomerDetailData["consents"][number]>();
  for (const consent of data.consents) {
    const key = `${consent.channel}:${consent.purpose}`;
    if (!latest.has(key)) latest.set(key, consent);
  }
  return [...latest.values()];
}

function ConsentPanel({ data }: { data: CustomerDetailData }) {
  const [state, action, pending] = useActionState(recordCustomerConsentAction, {});
  const currentIds = new Set(currentConsents(data).map((consent) => consent.id));
  return <Card>
    <div className="section-heading"><div><h2>Contact consent</h2><p>Consent records are organization-scoped and append-only. Recording consent never sends a message.</p></div></div>
    {data.canManage && (data.customer.email || data.customer.phone) && <details className={styles.noteDetails}>
      <summary>Record a consent change</summary>
      <form className={styles.detailForm} action={action}>
        <input type="hidden" name="customerId" value={data.customer.id}/>
        <label className="field"><span>Channel</span><select name="channel" defaultValue={data.customer.email ? "email" : "phone"}>
          <option value="email" disabled={!data.customer.email}>Email</option>
          <option value="phone" disabled={!data.customer.phone}>Phone</option>
          <option value="whatsapp" disabled={!data.customer.phone}>WhatsApp</option>
        </select></label>
        <label className="field"><span>Purpose</span><select name="purpose"><option value="appointment_updates">Appointment updates</option><option value="marketing">Marketing</option></select></label>
        <label className="field"><span>Consent status</span><select name="status"><option value="granted">Granted</option><option value="revoked">Revoked</option></select></label>
        <label className="field"><span>Evidence reference <small>Optional</small></span><input name="evidenceReference" maxLength={200} placeholder="For example: verbal consent at reception"/></label>
        <Feedback state={state}/><Button type="submit" disabled={pending}>{pending ? "Recording…" : "Record consent event"}</Button>
      </form>
    </details>}
    {data.canManage && !data.customer.email && !data.customer.phone && <p className={styles.helper}>Add a phone number or email address before recording channel consent.</p>}
    {data.consents.length ? <ul className={styles.consentList}>{data.consents.map((consent) => <li key={consent.id}>
      <div><strong>{consent.channel} · {consent.purpose.replaceAll("_", " ")}</strong><span>{consent.evidenceReference || "No evidence reference"}</span></div>
      <div><Badge tone={consent.status === "granted" ? "green" : "rose"}>{consent.status}</Badge>{currentIds.has(consent.id) && <Badge tone="violet">Current</Badge>}<time dateTime={consent.recordedAt}>{dateTime(consent.recordedAt, data.timeZone)}</time></div>
    </li>)}</ul> : <EmptyState title="No consent recorded" description="Capture a customer’s channel and purpose preference before any future outbound integration."/>}
  </Card>;
}

export function CustomerDetail({ data }: { data: CustomerDetailData }) {
  return <div className={styles.detailWorkspace}>
    <Link className={styles.backLink} href="/customers">← Back to customers</Link>
    <div className={styles.detailHeading}><div><p className="eyebrow">Customer profile · {data.branchName}</p><h2>{data.customer.displayName}</h2><p>Created {dateTime(data.customer.createdAt, data.timeZone)}</p></div>
      <Badge tone={data.customer.status === "active" ? "green" : "neutral"}>{data.customer.status}</Badge></div>
    <div className={styles.detailGrid}>
      {data.canManage && <CustomerProfileForm data={data}/>}
      <NotePanel data={data}/>
      <ConsentPanel data={data}/>
      <Card className={styles.historyCard}>
        <div className="section-heading"><div><h2>Appointments and service history</h2><p>Last visit · Upcoming appointment · Visit frequency</p></div></div>
        <EmptyState title="Appointment history is not available yet" description="This workspace will show real appointments and service history after the Appointments module is implemented. No visit totals are estimated."/>
      </Card>
      <Card className={styles.historyCard}>
        <div className="section-heading"><div><h2>Spending history</h2><p>Customer spend will use finalized financial records only.</p></div></div>
        <EmptyState title="Financial history is not available yet" description="No spending totals are shown because verified sales and payment records are not available in this phase."/>
      </Card>
    </div>
  </div>;
}

