"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@/components/ui/primitives";
import type { ActionState } from "@/shared/action-state";
import { registerOwnerAction, signInAction } from "../application/auth.actions";

function ActionMessage({ state }: { state: ActionState }) {
  return state.message ? <p className={state.success ? "form-message form-message--success" : "form-message"} role={state.success ? "status" : "alert"}>{state.message}</p> : null;
}

export function SignInForm() {
  const [state, action, pending] = useActionState(signInAction, {});
  return <form className="form-stack" action={action}>
    <label className="field"><span>Work email</span><input name="email" type="email" autoComplete="email" required aria-invalid={!!state.errors?.email} /></label>
    {state.errors?.email?.map((message) => <small key={message} className="field-error">{message}</small>)}
    <label className="field"><span>Password</span><input name="password" type="password" autoComplete="current-password" required aria-invalid={!!state.errors?.password} /></label>
    {state.errors?.password?.map((message) => <small key={message} className="field-error">{message}</small>)}
    <ActionMessage state={state}/>
    <Button type="submit" disabled={pending}>{pending ? "Signing in…" : "Sign in"}</Button>
    <p className="auth-foot">New to SalonOS? <Link href="/auth/sign-up">Create an owner account</Link></p>
  </form>;
}

export function SignUpForm() {
  const [state, action, pending] = useActionState(registerOwnerAction, {});
  return <form className="form-stack" action={action}>
    <label className="field"><span>Work email</span><input name="email" type="email" autoComplete="email" required aria-invalid={!!state.errors?.email} /></label>
    {state.errors?.email?.map((message) => <small key={message} className="field-error">{message}</small>)}
    <label className="field"><span>Password</span><input name="password" type="password" autoComplete="new-password" minLength={8} required aria-invalid={!!state.errors?.password} /><small>Use at least 8 characters.</small></label>
    {state.errors?.password?.map((message) => <small key={message} className="field-error">{message}</small>)}
    <ActionMessage state={state}/>
    <Button type="submit" disabled={pending}>{pending ? "Creating account…" : "Create owner account"}</Button>
    <p className="auth-foot">Already registered? <Link href="/auth/sign-in">Sign in</Link></p>
  </form>;
}
