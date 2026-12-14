"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Badge, Button, Card, EmptyState } from "@/components/ui/primitives";
import type { ActionState } from "@/shared/action-state";
import { createCustomerAction } from "../application/customer.actions";
import type { CustomerWorkspaceData } from "../application/customer.queries";
import styles from "./customer-workspace.module.css";

function Feedback({ state }: { state: ActionState }) {
  return state.message
    ? <p className={"form-message" + (state.success ? " form-message--success" : "")} role={state.success ? "status" : "alert"}>{state.message}</p>
    : null;
}

function CreateCustomerForm() {
  const [state, action, pending] = useActionState(createCustomerAction, {});
  return <Card className={styles.createCard}>
    <div className="section-heading"><div><h2>Add a customer</h2><p>Customer identity is shared within this organization after it is intentionally linked to a branch.</p></div></div>
    <form className={styles.customerForm} action={action}>
      <label className="field"><span>Customer name</span><input name="displayName" required minLength={2} maxLength={120} autoComplete="name"/></label>
      <label className="field"><span>Phone number <small>Optional</small></span><input name="phone" type="tel" maxLength={30} autoComplete="tel"/></label>
      <label className="field"><span>Email address <small>Optional</small></span><input name="email" type="email" maxLength={254} autoComplete="email"/></label>
      <p className={styles.helper}>Add a phone number or email to help find existing records. SalonOS checks exact contact matches and never merges records automatically.</p>
      <Feedback state={state}/>
      <Button type="submit" disabled={pending}>{pending ? "Adding…" : "Add customer"}</Button>
    </form>
  </Card>;
}

function CustomerSearch({ query, status }: { query: string; status: string }) {
  return <Card className={styles.searchCard}>
    <form className={styles.searchForm} action="/customers" method="get">
      <label className="field"><span>Search customers</span><input type="search" name="q" defaultValue={query} maxLength={120} placeholder="Name, phone or email"/></label>
      <label className="field"><span>Filter by status</span><select name="status" defaultValue={status}>
        <option value="active">Active</option><option value="inactive">Inactive</option><option value="all">All statuses</option>
      </select></label>
      <div className={styles.searchActions}><Button type="submit">Search customers</Button>{query && <Link className="button button--secondary" href="/customers">Clear search</Link>}</div>
    </form>
    <p className={styles.helper}>Search matches the start of a name or email, or the digits of a phone number. Up to 50 records are shown; refine the search for more.</p>
  </Card>;
}

function CustomerCard({ customer }: { customer: CustomerWorkspaceData["customers"][number] }) {
  return <Card className={styles.customerCard}>
    <div className={styles.customerHeading}>
      <div><p className="eyebrow">Customer</p><h3><Link href={`/customers/${customer.id}`}>{customer.displayName}</Link></h3></div>
      <Badge tone={customer.status === "active" ? "green" : "neutral"}>{customer.status}</Badge>
    </div>
    <div className={styles.contactList}>
      <span><small>Phone</small><b>{customer.phone || "Not provided"}</b></span>
      <span><small>Email</small><b>{customer.email || "Not provided"}</b></span>
    </div>
    <Link className={styles.profileLink} href={`/customers/${customer.id}`}>Open customer profile <span aria-hidden="true">→</span></Link>
  </Card>;
}

export function CustomerWorkspace({ data }: { data: CustomerWorkspaceData }) {
  return <div className={styles.workspace}>
    {data.canManage && <CreateCustomerForm/>}
    <section aria-labelledby="customer-list-title">
      <div className="section-heading"><div><h2 id="customer-list-title">Customers at {data.branchName}</h2>
        <p>Contact details are scoped to this branch and the organization’s approved customer access rules.</p></div>
        <Badge tone="violet">{data.customers.length} shown</Badge></div>
      <CustomerSearch query={data.query} status={data.status}/>
      {data.customers.length
        ? <div className={styles.customerGrid}>{data.customers.map((customer) => <CustomerCard key={customer.id} customer={customer}/>)}</div>
        : <EmptyState title={data.query ? "No customer matches" : "No customers at this branch yet"}
          description={data.query ? "Try a shorter name, phone number or email, or clear the filters." : "Add a customer to create the first branch profile. Appointment history will appear when appointment records are available."}/>}
    </section>
  </div>;
}

