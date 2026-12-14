"use client";

import { useActionState } from "react";
import { Button, Card } from "@/components/ui/primitives";
import type { ActionState } from "@/shared/action-state";
import { createServiceProviderAction } from "../application/providers.actions";

function Feedback({ state }: { state: ActionState }) {
  return state.message ? <p className={`form-message${state.success ? " form-message--success" : ""}`} role={state.success ? "status" : "alert"}>{state.message}</p> : null;
}

export function ProviderSetupForm() {
  const [state, action, pending] = useActionState(createServiceProviderAction, {});
  return <Card className="catalog-panel">
    <div className="section-heading"><div><h2>Add a service provider</h2><p>Creates a named staff profile assigned to this branch.</p></div></div>
    <form className="catalog-form" action={action}>
      <label className="field"><span>Provider name</span><input name="displayName" required minLength={2} maxLength={120} autoComplete="off" aria-describedby="provider-setup-note"/></label>
      <p className="catalog-note" id="provider-setup-note">Contact details, working hours, breaks, leave and role access are managed in the Staff module.</p>
      <Feedback state={state}/>
      <Button type="submit" disabled={pending}>{pending ? "Adding…" : "Add provider"}</Button>
    </form>
  </Card>;
}
