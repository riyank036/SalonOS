"use client";

import { useActionState, useState } from "react";
import { Badge, Button, Card, EmptyState } from "@/components/ui/primitives";
import type { ActionState } from "@/shared/action-state";
import {
  cancelStaffExceptionAction,
  createStaffExceptionAction,
  createStaffMemberAction,
  saveStaffBranchAssignmentsAction,
  saveStaffWeeklyScheduleAction,
  updateStaffMemberAction,
} from "../application/staff.actions";
import type { StaffMember, StaffScheduleDay, StaffWorkspaceData } from "../application/staff.queries";
import styles from "./staff-workspace.module.css";

const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function Feedback({ state }: { state: ActionState }) {
  return state.message
    ? <p className={"form-message" + (state.success ? " form-message--success" : "")} role={state.success ? "status" : "alert"}>{state.message}</p>
    : null;
}

function StaffCreateForm({ branchName }: { branchName: string }) {
  const [state, action, pending] = useActionState(createStaffMemberAction, {});
  return <Card className="staff-panel">
    <div className="section-heading"><div><h2>Add a team member</h2><p>The new profile will be assigned to {branchName}. Account access remains managed by organization membership.</p></div></div>
    <form className="staff-form" action={action}>
      <div className={styles.formColumns}>
        <label className="field"><span>Full name</span><input name="displayName" required minLength={2} maxLength={120} autoComplete="name"/></label>
        <label className="field"><span>Job title <small>Optional</small></span><input name="jobTitle" maxLength={80} placeholder="Stylist, therapist, receptionist"/></label>
      </div>
      <div className={styles.formColumns}>
        <label className="field"><span>Work email <small>Optional</small></span><input name="email" type="email" maxLength={254} autoComplete="email"/></label>
        <label className="field"><span>Contact number <small>Optional</small></span><input name="phone" type="tel" maxLength={30} autoComplete="tel"/></label>
      </div>
      <Feedback state={state}/>
      <Button type="submit" disabled={pending}>{pending ? "Adding…" : "Add team member"}</Button>
    </form>
  </Card>;
}

function StaffProfileForm({ staff }: { staff: StaffMember }) {
  const [state, action, pending] = useActionState(updateStaffMemberAction, {});
  return <details className={styles.staffDetails}>
    <summary>Edit staff profile</summary>
    <form className="staff-form" action={action}>
      <input type="hidden" name="staffId" value={staff.id}/>
      <label className="field"><span>Full name</span><input name="displayName" defaultValue={staff.displayName} required minLength={2} maxLength={120}/></label>
      <label className="field"><span>Job title</span><input name="jobTitle" defaultValue={staff.jobTitle ?? ""} maxLength={80}/></label>
      <label className="field"><span>Work email</span><input name="email" type="email" defaultValue={staff.email ?? ""} maxLength={254}/></label>
      <label className="field"><span>Contact number</span><input name="phone" type="tel" defaultValue={staff.phone ?? ""} maxLength={30}/></label>
      <label className="field"><span>Employment status</span><select name="status" defaultValue={staff.status}><option value="active">Active</option><option value="inactive">Inactive</option></select></label>
      <Feedback state={state}/>
      <Button variant="secondary" type="submit" disabled={pending}>{pending ? "Saving…" : "Save profile"}</Button>
    </form>
  </details>;
}

function BranchAssignmentsForm({ staff, branches }: { staff: StaffMember; branches: StaffWorkspaceData["branches"] }) {
  const [state, action, pending] = useActionState(saveStaffBranchAssignmentsAction, {});
  return <details className={styles.staffDetails}>
    <summary>Branch assignments</summary>
    <form className="staff-form" action={action}>
      <input type="hidden" name="staffId" value={staff.id}/>
      <fieldset className={styles.branchChoices}>
        <legend>Active branches</legend>
        {branches.map((branch) => <label key={branch.id}>
          <input type="checkbox" name="branchIds" value={branch.id} defaultChecked={staff.activeBranchIds.includes(branch.id)}/>
          <span>{branch.name}</span>
        </label>)}
      </fieldset>
      <p className="staff-note">Removing a branch ends the assignment today in that branch’s time zone. Existing records remain available to authorized managers.</p>
      <Feedback state={state}/>
      <Button variant="secondary" type="submit" disabled={pending}>{pending ? "Saving…" : "Save branch assignments"}</Button>
    </form>
  </details>;
}

function ScheduleEditor({ staff, schedule, branchClosedDays }: { staff: StaffMember; schedule: StaffScheduleDay[]; branchClosedDays: number[] }) {
  const [state, action, pending] = useActionState(saveStaffWeeklyScheduleAction, {});
  const [days, setDays] = useState(schedule);
  const updateDay = (dayIndex: number, changes: Partial<StaffScheduleDay>) => {
    setDays((current) => current.map((day) => day.day_of_week === dayIndex ? { ...day, ...changes } : day));
  };
  const setDayOff = (day: StaffScheduleDay, checked: boolean) => {
    updateDay(day.day_of_week, checked
      ? { is_day_off: true, opens_at: null, closes_at: null, breaks: [] }
      : { is_day_off: false, opens_at: null, closes_at: null, breaks: [] });
  };
  return <details className={styles.staffDetails}>
    <summary>Weekly schedule, holidays and breaks</summary>
    {!staff.scheduleConfigured && <p className="staff-note">This form starts with the branch’s published opening hours as a draft. Review the hours before saving.</p>}
    <form className={styles.scheduleForm} action={action}>
      <input type="hidden" name="staffId" value={staff.id}/>
      <input type="hidden" name="schedule" value={JSON.stringify(days)}/>
      <div className={styles.scheduleDays}>
        {days.map((day) => {
          const name = weekdays[day.day_of_week];
          const branchClosed = branchClosedDays.includes(day.day_of_week);
          return <fieldset className={styles.scheduleDay} key={day.day_of_week}>
            <legend>{name}</legend>
            <label className={styles.dayOff}>
              <input type="checkbox" checked={day.is_day_off} disabled={branchClosed}
                onChange={(event) => setDayOff(day, event.currentTarget.checked)}
                aria-label={name + " weekly off"}/>
              <span>{branchClosed ? "Branch closed" : "Weekly off"}</span>
            </label>
            <div className={styles.formColumns}>
              <label className="field"><span>{name} opens at</span><input type="time" value={day.opens_at ?? ""} disabled={day.is_day_off || branchClosed}
                onChange={(event) => updateDay(day.day_of_week, { opens_at: event.currentTarget.value || null })}/></label>
              <label className="field"><span>{name} closes at</span><input type="time" value={day.closes_at ?? ""} disabled={day.is_day_off || branchClosed}
                onChange={(event) => updateDay(day.day_of_week, { closes_at: event.currentTarget.value || null })}/></label>
            </div>
            {!day.is_day_off && !branchClosed && <div className={styles.breaks}>
              <p>Breaks</p>
              {day.breaks.map((breakTime, breakIndex) => <div className={styles.breakRow} key={day.day_of_week + "-" + breakIndex}>
                <label className="field"><span>{name} break {breakIndex + 1} starts</span><input type="time" value={breakTime.starts_at}
                  onChange={(event) => updateDay(day.day_of_week, { breaks: day.breaks.map((item, index) => index === breakIndex ? { ...item, starts_at: event.currentTarget.value } : item) })}/></label>
                <label className="field"><span>{name} break {breakIndex + 1} ends</span><input type="time" value={breakTime.ends_at}
                  onChange={(event) => updateDay(day.day_of_week, { breaks: day.breaks.map((item, index) => index === breakIndex ? { ...item, ends_at: event.currentTarget.value } : item) })}/></label>
                <Button variant="ghost" type="button" aria-label={"Remove " + name + " break " + (breakIndex + 1)}
                  onClick={() => updateDay(day.day_of_week, { breaks: day.breaks.filter((_, index) => index !== breakIndex) })}>Remove break</Button>
              </div>)}
              {day.breaks.length < 5 && <Button variant="secondary" type="button"
                onClick={() => updateDay(day.day_of_week, { breaks: [...day.breaks, { starts_at: "", ends_at: "" }] })}>Add break</Button>}
            </div>}
          </fieldset>;
        })}
      </div>
      <Feedback state={state}/>
      <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save weekly schedule"}</Button>
    </form>
  </details>;
}

function ReadOnlySchedule({ schedule }: { schedule: StaffScheduleDay[] }) {
  return <details className={styles.staffDetails}>
    <summary>Your weekly schedule</summary>
    <ul className={styles.readOnlySchedule}>
      {schedule.map((day) => <li key={day.day_of_week}>
        <strong>{weekdays[day.day_of_week]}</strong>
        <span>{day.is_day_off ? "Weekly off" : day.opens_at + "–" + day.closes_at}</span>
        {!day.is_day_off && day.breaks.length > 0 && <small>{day.breaks.map((item) => item.starts_at + "–" + item.ends_at).join(", ")}</small>}
      </li>)}
    </ul>
  </details>;
}

function ExceptionForm({ staff }: { staff: StaffMember }) {
  const [state, action, pending] = useActionState(createStaffExceptionAction, {});
  const [allDay, setAllDay] = useState(false);
  return <details className={styles.staffDetails}>
    <summary>Leave and unavailability</summary>
    <form className="staff-form" action={action}>
      <input type="hidden" name="staffId" value={staff.id}/>
      <label className="field"><span>Entry type</span><select name="exceptionType" defaultValue="leave"><option value="leave">Leave</option><option value="unavailable">Unavailable</option><option value="training">Training</option></select></label>
      <div className={styles.formColumns}>
        <label className="field"><span>Start date</span><input name="startDate" type="date" required/></label>
        <label className="field"><span>End date</span><input name="endDate" type="date" required/></label>
      </div>
      <label className={styles.dayOff}><input type="checkbox" name="isAllDay" checked={allDay} onChange={(event) => setAllDay(event.currentTarget.checked)}/><span>All day</span></label>
      {!allDay && <div className={styles.formColumns}>
        <label className="field"><span>Start time</span><input name="startTime" type="time" required/></label>
        <label className="field"><span>End time</span><input name="endTime" type="time" required/></label>
      </div>}
      <label className="field"><span>Operational note <small>Optional</small></span><textarea name="reason" rows={2} maxLength={500} placeholder="Avoid medical or other sensitive personal details."/></label>
      <Feedback state={state}/>
      <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save leave entry"}</Button>
    </form>
  </details>;
}

function exceptionRange(exception: StaffMember["exceptions"][number], timeZone: string) {
  if (exception.isAllDay) {
    const dateFormat = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone });
    const start = new Date(exception.startsAt);
    const end = new Date(new Date(exception.endsAt).getTime() - 1);
    const startDate = dateFormat.format(start);
    const endDate = dateFormat.format(end);
    return startDate === endDate ? "All day · " + startDate : "All day · " + startDate + "–" + endDate;
  }
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone })
    .formatRange(new Date(exception.startsAt), new Date(exception.endsAt));
}

function ExceptionList({ staff, timeZone, canManage }: { staff: StaffMember; timeZone: string; canManage: boolean }) {
  if (staff.exceptions.length === 0) return <p className="staff-note">No active leave or unavailability entries at this branch.</p>;
  return <ul className={styles.exceptionList}>
    {staff.exceptions.map((exception) => <li key={exception.id}>
      <div><strong>{exception.exceptionType}</strong><span>{exceptionRange(exception, timeZone)}</span>{exception.reason && <small>{exception.reason}</small>}</div>
      {canManage && <CancelExceptionForm exception={exception}/>}
    </li>)}
  </ul>;
}

function CancelExceptionForm({ exception }: { exception: StaffMember["exceptions"][number] }) {
  const [state, action, pending] = useActionState(cancelStaffExceptionAction, {});
  return <form action={action}>
    <input type="hidden" name="exceptionId" value={exception.id}/>
    <Feedback state={state}/>
    <Button variant="ghost" type="submit" disabled={pending} aria-label={"Cancel " + exception.exceptionType}>{pending ? "Cancelling…" : "Cancel"}</Button>
  </form>;
}

function StaffCard({ staff, data }: { staff: StaffMember; data: StaffWorkspaceData }) {
  const branchNames = data.branches.filter((branch) => staff.activeBranchIds.includes(branch.id)).map((branch) => branch.name);
  return <Card className={styles.staffCard}>
    <div className={styles.staffHeading}>
      <div><p className="eyebrow">{staff.jobTitle || "Team member"}</p><h3>{staff.displayName}</h3></div>
      <Badge tone={staff.status === "active" ? "green" : "neutral"}>{staff.status}</Badge>
    </div>
    <div className={styles.contactGrid}>
      <span><small>Work email</small><b>{staff.email || "Not provided"}</b></span>
      <span><small>Contact number</small><b>{staff.phone || "Not provided"}</b></span>
      <span><small>Active branches</small><b>{branchNames.join(", ") || "No active assignment"}</b></span>
    </div>
    {data.canManageProfiles && <StaffProfileForm staff={staff}/>}
    {data.canManageAssignments && <BranchAssignmentsForm staff={staff} branches={data.branches}/>}
    {staff.assignedToActiveBranch && staff.status === "active" && data.canManageSchedule
      ? <ScheduleEditor staff={staff} schedule={staff.schedule} branchClosedDays={data.branchClosedDays}/>
      : data.canViewOwnSchedule && staff.assignedToActiveBranch
        ? <ReadOnlySchedule schedule={staff.schedule}/>
        : <p className="staff-note">{staff.status === "inactive" ? "Inactive staff cannot receive new schedules." : "Schedule and leave are managed for assigned branches."}</p>}
    {staff.assignedToActiveBranch && staff.status === "active" && data.canManageLeave
      ? <ExceptionForm staff={staff}/>
      : null}
    {staff.assignedToActiveBranch && <ExceptionList staff={staff} timeZone={data.timeZone} canManage={data.canManageLeave}/>}
  </Card>;
}

export function StaffWorkspace({ data }: { data: StaffWorkspaceData }) {
  return <div className={styles.workspace}>
    {data.canManageProfiles && <StaffCreateForm branchName={data.branchName}/>}
    <section aria-labelledby="staff-list-title">
      <div className="section-heading">
        <div><h2 id="staff-list-title">{data.canViewOwnSchedule && !data.canManageProfiles ? "Your staff profile" : "Team at " + data.branchName}</h2>
          <p>Staff profile and schedule records for {data.organizationName}. Branch schedules are shown in the branch time zone.</p></div>
        <Badge tone="violet">{data.staff.length} team members</Badge>
      </div>
      {data.staff.length === 0
        ? <EmptyState title={data.canViewOwnSchedule ? "No linked staff profile" : "No staff profiles yet"}
          description={data.canViewOwnSchedule ? "Ask an organization admin to link your member account to a staff profile." : "Add a staff profile to manage assignments and weekly availability."}/>
        : <div className={styles.staffList}>{data.staff.map((staff) => <StaffCard key={staff.id} staff={staff} data={data}/>)}</div>}
      <p className={styles.scopeNote}>Showing records permitted for the active branch: {data.branchName} · {data.timeZone}. Employee contact details are visible only to authorized staff managers and the linked employee.</p>
    </section>
  </div>;
}
