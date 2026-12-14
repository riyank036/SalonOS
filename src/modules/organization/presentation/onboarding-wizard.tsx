"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Button, Card } from "@/components/ui/primitives";
import { signOutAction } from "@/modules/identity-access/application/auth.actions";
import type { ActionState } from "@/shared/action-state";
import {
  completeOnboardingAction,
  moveOnboardingStepAction,
  saveBusinessHoursAction,
  saveInitialBranchAction,
  saveOrganizationInfoAction,
  saveServiceCategoriesAction,
  startOrganizationAction,
} from "../application/onboarding.actions";

type BranchData = { id: string; name: string; code: string; time_zone: string; address_line_1: string | null; address_line_2: string | null; city: string | null; state: string | null; postal_code: string | null; phone: string | null };
type HourData = { day_of_week: number; opens_at: string | null; closes_at: string | null; is_closed: boolean };
type WizardData = {
  step: number;
  organizationId: string | null;
  organizationName: string;
  legalName: string;
  ownerName: string;
  branch: BranchData | null;
  hours: HourData[];
  categories: string[];
};

function Feedback({ state }: { state: ActionState }) {
  return state.message ? <p className={`form-message${state.success ? " form-message--success" : ""}`} role={state.success ? "status" : "alert"}>{state.message}</p> : null;
}

function BackButton({ organizationId, targetStep }: { organizationId: string; targetStep: number }) {
  return <form action={moveOnboardingStepAction}>
    <input type="hidden" name="organizationId" value={organizationId}/>
    <input type="hidden" name="targetStep" value={targetStep}/>
    <Button variant="ghost" type="submit">Back</Button>
  </form>;
}

export function OnboardingWizard({ data }: { data: WizardData }) {
  const [startState, startAction, startPending] = useActionState(startOrganizationAction, {});
  const [infoState, infoAction, infoPending] = useActionState(saveOrganizationInfoAction, {});
  const [branchState, branchAction, branchPending] = useActionState(saveInitialBranchAction, {});
  const [hoursState, hoursAction, hoursPending] = useActionState(saveBusinessHoursAction, {});
  const [categoryState, categoryAction, categoryPending] = useActionState(saveServiceCategoriesAction, {});
  const [completeState, completeAction, completePending] = useActionState(completeOnboardingAction, {});
  const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const hoursByDay = new Map(data.hours.map((hour) => [hour.day_of_week, hour]));

  return <main className="onboarding"><header><Link href="/dashboard" className="brand"><span className="brand-mark"><i/><i/><i/></span><span>SalonOS <b>AI</b></span></Link><div className="topbar-actions"><span className="badge badge--violet">Owner setup</span><form action={signOutAction}><Button variant="ghost" type="submit">Sign out</Button></form></div></header><div className="onboarding-main">
    <p className="eyebrow">{data.organizationId ? `Step ${data.step} of 6` : "Step 1 of 6"}</p>
    <h1>{data.organizationId ? data.organizationName : "Create your organization"}</h1>
    <p className="page-description">Your progress is saved to your account. Return any time to continue setup.</p>
    <div className="progress" aria-label={`Step ${data.organizationId ? data.step : 1} of 6`}>
      {Array.from({ length: 6 }, (_, index) => <i key={index} className={index < (data.organizationId ? data.step : 1) ? "progress-done" : ""}/>)}</div>
    <Card className="onboard-card">
      {!data.organizationId && <><h2>Start with your salon workspace</h2><p className="page-description">This creates your organization and owner membership once. If you return later, setup resumes at the saved step.</p><form className="form-stack" action={startAction}>
        <label className="field"><span>Your name</span><input name="ownerName" autoComplete="name" required maxLength={120}/></label>
        <label className="field"><span>Salon or organization name</span><input name="organizationName" required minLength={2} maxLength={120}/></label>
        <Feedback state={startState}/><Button type="submit" disabled={startPending}>{startPending ? "Saving…" : "Create organization"}</Button>
      </form></>}

      {data.organizationId && data.step === 2 && <><h2>Salon information</h2><p className="page-description">Set the name customers and staff will recognize. A legal name is optional during setup.</p><form className="form-stack" action={infoAction}>
        <input type="hidden" name="organizationId" value={data.organizationId}/>
        <label className="field"><span>Salon or organization name</span><input name="displayName" defaultValue={data.organizationName} required minLength={2} maxLength={120}/></label>
        <label className="field"><span>Legal name <small>Optional</small></span><input name="legalName" defaultValue={data.legalName} maxLength={160}/></label>
        <Feedback state={infoState}/><Button type="submit" disabled={infoPending}>{infoPending ? "Saving…" : "Save and continue"}</Button>
      </form></>}

      {data.organizationId && data.step === 3 && <><h2>Set up your first branch</h2><p className="page-description">Branch addresses and contact details can be completed now or updated later.</p><form id="onboarding-branch-form" className="form-stack" action={branchAction}>
        <input type="hidden" name="organizationId" value={data.organizationId}/>
        <label className="field"><span>Branch name</span><input name="name" defaultValue={data.branch?.name ?? ""} required maxLength={120}/></label>
        <div className="form-columns"><label className="field"><span>Branch code</span><input name="code" defaultValue={data.branch?.code ?? ""} placeholder="MAIN" required maxLength={20}/></label><label className="field"><span>Time zone</span><input name="timeZone" defaultValue={data.branch?.time_zone ?? "Asia/Kolkata"} required placeholder="Asia/Kolkata"/></label></div>
        <label className="field"><span>Address line 1 <small>Optional</small></span><input name="address1" defaultValue={data.branch?.address_line_1 ?? ""} maxLength={180}/></label>
        <label className="field"><span>Address line 2 <small>Optional</small></span><input name="address2" defaultValue={data.branch?.address_line_2 ?? ""} maxLength={180}/></label>
        <div className="form-columns"><label className="field"><span>City <small>Optional</small></span><input name="city" defaultValue={data.branch?.city ?? ""} maxLength={100}/></label><label className="field"><span>State <small>Optional</small></span><input name="state" defaultValue={data.branch?.state ?? ""} maxLength={100}/></label></div>
        <div className="form-columns"><label className="field"><span>Postal code <small>Optional</small></span><input name="postal" defaultValue={data.branch?.postal_code ?? ""} maxLength={16}/></label><label className="field"><span>Branch phone <small>Optional</small></span><input name="phone" defaultValue={data.branch?.phone ?? ""} type="tel" maxLength={24}/></label></div>
        <Feedback state={branchState}/>
      </form><div className="onboard-actions"><BackButton organizationId={data.organizationId} targetStep={2}/><Button form="onboarding-branch-form" type="submit" disabled={branchPending}>{branchPending ? "Saving…" : "Save branch"}</Button></div></>}

      {data.organizationId && data.step === 4 && data.branch && <><h2>Configure weekly hours</h2><p className="page-description">Set opening and closing times for each day. Mark closed days explicitly.</p><form id="onboarding-hours-form" className="form-stack" action={hoursAction}>
        <input type="hidden" name="organizationId" value={data.organizationId}/><input type="hidden" name="branchId" value={data.branch.id}/>
        <div className="hours-list">{dayNames.map((name, day) => { const value = hoursByDay.get(day); return <div className="hours-row" key={day}><strong>{name}</strong><label className="field"><span className="visually-hidden">{name} opens at</span><input type="time" name={`opensAt-${day}`} defaultValue={value?.opens_at?.slice(0, 5) ?? ""} aria-label={`${name} opens at`}/></label><label className="field"><span className="visually-hidden">{name} closes at</span><input type="time" name={`closesAt-${day}`} defaultValue={value?.closes_at?.slice(0, 5) ?? ""} aria-label={`${name} closes at`}/></label><label className="closed-day"><input type="checkbox" name={`closed-${day}`} defaultChecked={value?.is_closed ?? false} aria-label={`${name} closed`}/> Closed</label></div>; })}</div>
        <Feedback state={hoursState}/>
      </form><div className="onboard-actions"><BackButton organizationId={data.organizationId} targetStep={3}/><Button form="onboarding-hours-form" type="submit" disabled={hoursPending}>{hoursPending ? "Saving…" : "Save working hours"}</Button></div></>}

      {data.organizationId && data.step === 5 && <><h2>Add service categories</h2><p className="page-description">Add the broad service groups your salon offers. You can manage the catalog later.</p><form id="onboarding-categories-form" className="form-stack" action={categoryAction}>
        <input type="hidden" name="organizationId" value={data.organizationId}/>
        <label className="field"><span>Categories</span><textarea name="categories" defaultValue={data.categories.join(", ")} rows={4} placeholder="Hair, Skin, Nails" required maxLength={1600}/><small>Separate names with commas or new lines. Existing categories are preserved when you continue setup.</small></label>
        <Feedback state={categoryState}/>
      </form><div className="onboard-actions"><BackButton organizationId={data.organizationId} targetStep={4}/><Button form="onboarding-categories-form" type="submit" disabled={categoryPending}>{categoryPending ? "Saving…" : "Save categories"}</Button></div></>}

      {data.organizationId && data.step === 6 && <><h2>Your first branch is ready to activate</h2><p className="page-description">Review setup in the previous steps if needed. Finishing activates this organization and branch.</p><ul className="setup-summary"><li><span>Branch</span><strong>{data.branch?.name}</strong></li><li><span>Weekly schedule</span><strong>{data.hours.length} days configured</strong></li><li><span>Service categories</span><strong>{data.categories.length} added</strong></li></ul><div className="onboard-actions">
        <BackButton organizationId={data.organizationId} targetStep={5}/><form id="onboarding-complete-form" action={completeAction}><input type="hidden" name="organizationId" value={data.organizationId}/><Feedback state={completeState}/><Button type="submit" disabled={completePending}>{completePending ? "Finishing setup…" : "Finish setup"}</Button></form>
      </div></>}
    </Card>
  </div></main>;
}
