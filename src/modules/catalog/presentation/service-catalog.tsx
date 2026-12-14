"use client";

import { useActionState } from "react";
import { Badge, Button, Card, EmptyState } from "@/components/ui/primitives";
import type { ActionState } from "@/shared/action-state";
import { createServiceAction, createServiceCategoryAction, updateBranchServiceAction, updateServiceAction, updateServiceCategoryAction, updateServiceStaffAction } from "../application/service.actions";
import type { ServiceCatalogData } from "../application/service-catalog.queries";
import { ProviderSetupForm } from "@/modules/staff/presentation/provider-setup-form";
import styles from "./service-catalog.module.css";

function Feedback({ state }: { state: ActionState }) {
  return state.message ? <p className={`form-message${state.success ? " form-message--success" : ""}`} role={state.success ? "status" : "alert"}>{state.message}</p> : null;
}

function formatMoney(amount: string, currency: string) {
  const [integerPart, fractionPart = ""] = amount.split(".");
  const integer = integerPart.replace(/^0+(?=\d)/, "");
  const groupedInteger = integer.length <= 3
    ? integer
    : `${[integer.slice(0, -3).match(/.{1,2}/g)?.join(",") ?? "", integer.slice(-3)].filter(Boolean).join(",")}`;
  const significantFraction = fractionPart.replace(/0+$/, "");
  const fraction = significantFraction.length === 1 ? significantFraction + "0" : significantFraction;
  let symbol = `${currency} `;
  try {
    symbol = new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 0 })
      .formatToParts(0).find((part) => part.type === "currency")?.value ?? symbol;
  } catch {
    // Keep the database currency code visible if a future organization uses an unsupported code.
  }
  return `${symbol}${groupedInteger}${fraction ? `.${fraction}` : ""}`;
}

function CategoryCreateForm() {
  const [state, action, pending] = useActionState(createServiceCategoryAction, {});
  return <form className="catalog-form catalog-form--inline" action={action}>
    <label className="field"><span>Category name</span><input name="name" required minLength={2} maxLength={80} autoComplete="off"/></label>
    <Feedback state={state}/>
    <Button type="submit" disabled={pending}>{pending ? "Adding…" : "Add category"}</Button>
  </form>;
}

function CategoryEditor({ category }: { category: ServiceCatalogData["categories"][number] }) {
  const [state, action, pending] = useActionState(updateServiceCategoryAction, {});
  return <form className={styles.categoryRow} action={action}>
    <input type="hidden" name="categoryId" value={category.id}/>
    <label className="visually-hidden" htmlFor={`category-${category.id}`}>Category name</label>
    <input id={`category-${category.id}`} name="name" defaultValue={category.name} required minLength={2} maxLength={80}/>
    <select name="status" defaultValue={category.status} aria-label={`${category.name} status`}>
      <option value="active">Active</option><option value="archived">Archived</option>
    </select>
    <Button variant="secondary" type="submit" disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
    <Feedback state={state}/>
  </form>;
}

function CategoryPanel({ data }: { data: ServiceCatalogData }) {
  return <Card className="catalog-panel">
    <div className="section-heading"><div><h2>Service categories</h2><p>Organization-wide groups shared across branches.</p></div></div>
    {data.canManageServices && <CategoryCreateForm/>}
    <div className={styles.categoryList}>
      {data.categories.length === 0
        ? <p className="catalog-note">No categories yet. Add a category before creating a service.</p>
        : data.categories.map((category) => data.canManageServices
          ? <CategoryEditor key={category.id} category={category}/>
          : <div className={styles.categoryReadOnly} key={category.id}><span>{category.name}</span><Badge tone={category.status === "active" ? "green" : "neutral"}>{category.status}</Badge></div>)}
    </div>
  </Card>;
}

function ServiceCreateForm({ data }: { data: ServiceCatalogData }) {
  const [state, action, pending] = useActionState(createServiceAction, {});
  const activeCategories = data.categories.filter((category) => category.status === "active");
  return <Card className="catalog-panel">
    <div className="section-heading"><div><h2>Add a service</h2><p>New services start enabled for {data.branchName}.</p></div></div>
    {activeCategories.length === 0
      ? <p className="catalog-note">Add an active service category first.</p>
      : <form className="catalog-form" action={action}>
        <label className="field"><span>Service name</span><input name="name" required minLength={2} maxLength={120} autoComplete="off"/></label>
        <label className="field"><span>Category</span><select name="categoryId" required defaultValue=""><option value="" disabled>Choose a category</option>{activeCategories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
        <label className="field"><span>Description <small>Optional</small></span><textarea name="description" rows={2} maxLength={2000}/></label>
        <div className={styles.formColumns}>
          <label className="field"><span>Duration (minutes)</span><input name="durationMinutes" type="number" min={1} max={1440} step={1} defaultValue={45} required/></label>
          <label className="field"><span>Buffer (minutes)</span><input name="bufferMinutes" type="number" min={0} max={240} step={1} defaultValue={0} required/></label>
        </div>
        <div className={styles.formColumns}>
          <label className="field"><span>Base price ({data.currency})</span><input name="priceAmount" inputMode="decimal" required pattern="(?:0|[1-9][0-9]{0,14})(?:\.[0-9]{1,4})?" title="Use a non-negative amount with up to four decimal places." placeholder="1200.00"/></label>
          <label className="field"><span>Status</span><select name="status" defaultValue="active"><option value="active">Active</option><option value="inactive">Inactive</option></select></label>
        </div>
        <Feedback state={state}/>
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Create service"}</Button>
      </form>}
  </Card>;
}

function ServiceDefinitionForm({ service, categories }: { service: ServiceCatalogData["services"][number]; categories: ServiceCatalogData["categories"] }) {
  const [state, action, pending] = useActionState(updateServiceAction, {});
  const activeCategories = categories.filter((category) => category.status === "active");
  const currentCategoryActive = activeCategories.some((category) => category.id === service.categoryId);
  return <form className="catalog-form" action={action}>
    <input type="hidden" name="serviceId" value={service.id}/>
    <label className="field"><span>Service name</span><input name="name" defaultValue={service.name} required minLength={2} maxLength={120}/></label>
    <label className="field"><span>Category</span><select name="categoryId" defaultValue={currentCategoryActive ? service.categoryId : ""} required>
      {!currentCategoryActive && <option value="" disabled>{service.categoryName} is archived — choose an active category</option>}
      {activeCategories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
    </select></label>
    <label className="field"><span>Description</span><textarea name="description" defaultValue={service.description} rows={2} maxLength={2000}/></label>
    <div className={styles.formColumns}>
      <label className="field"><span>Duration (minutes)</span><input name="durationMinutes" type="number" min={1} max={1440} step={1} defaultValue={service.durationMinutes} required/></label>
      <label className="field"><span>Buffer (minutes)</span><input name="bufferMinutes" type="number" min={0} max={240} step={1} defaultValue={service.bufferMinutes} required/></label>
    </div>
    <div className={styles.formColumns}>
      <label className="field"><span>Base price ({service.currency})</span><input name="priceAmount" inputMode="decimal" defaultValue={service.priceAmount} required pattern="(?:0|[1-9][0-9]{0,14})(?:\.[0-9]{1,4})?" title="Use a non-negative amount with up to four decimal places."/></label>
      <label className="field"><span>Status</span><select name="status" defaultValue={service.status}><option value="active">Active</option><option value="inactive">Inactive</option></select></label>
    </div>
    <Feedback state={state}/>
    <Button variant="secondary" type="submit" disabled={pending}>{pending ? "Saving…" : "Save service details"}</Button>
  </form>;
}

function BranchAvailabilityForm({ service, currency }: { service: ServiceCatalogData["services"][number]; currency: string }) {
  const [state, action, pending] = useActionState(updateBranchServiceAction, {});
  return <form className="catalog-form" action={action}>
    <input type="hidden" name="serviceId" value={service.id}/>
    <label className="field"><span>Availability at this branch</span><select name="isEnabled" defaultValue={service.branchEnabled && service.status === "active" ? "true" : "false"}>
      <option value="true">Available</option><option value="false">Not available</option>
    </select></label>
    <div className={styles.formColumns}>
      <label className="field"><span>Branch price override ({currency})</span><input name="priceOverrideAmount" inputMode="decimal" defaultValue={service.priceOverrideAmount ?? ""} pattern="(?:0|[1-9][0-9]{0,14})(?:\.[0-9]{1,4})?" title="Leave blank to use the base price; otherwise enter up to four decimal places."/></label>
      <label className="field"><span>Branch duration override</span><input name="durationOverrideMinutes" type="number" min={1} max={1440} step={1} defaultValue={service.durationOverrideMinutes ?? ""} placeholder={`${service.durationMinutes} min`}/></label>
    </div>
    <p className="catalog-note">Blank overrides use the organization-wide price and duration. Buffer time remains part of the service definition.</p>
    <Feedback state={state}/>
    <Button variant="secondary" type="submit" disabled={pending}>{pending ? "Saving…" : "Save branch settings"}</Button>
  </form>;
}

function ServiceStaffForm({ service, providers }: { service: ServiceCatalogData["services"][number]; providers: ServiceCatalogData["providers"] }) {
  const [state, action, pending] = useActionState(updateServiceStaffAction, {});
  if (!service.branchEnabled || service.status !== "active") return <p className="catalog-note">Enable this active service at the branch before assigning providers.</p>;
  if (providers.length === 0) return <p className="catalog-note">No active providers are assigned to this branch yet. Add a service provider above.</p>;
  return <form className="catalog-form" action={action}>
    <input type="hidden" name="serviceId" value={service.id}/>
    <fieldset className={styles.providerList}>
      <legend>Providers eligible for this service</legend>
      {providers.map((provider) => <label key={provider.id} className={styles.providerOption}>
        <input type="checkbox" name="staffIds" value={provider.id} defaultChecked={service.assignedStaffIds.includes(provider.id)}/>
        <span>{provider.displayName}</span>
      </label>)}
    </fieldset>
    <Feedback state={state}/>
    <Button variant="secondary" type="submit" disabled={pending}>{pending ? "Saving…" : "Save eligible staff"}</Button>
  </form>;
}

function ServiceCard({ service, data }: { service: ServiceCatalogData["services"][number]; data: ServiceCatalogData }) {
  const effectivePrice = service.priceOverrideAmount ?? service.priceAmount;
  const effectiveDuration = service.durationOverrideMinutes ?? service.durationMinutes;
  const available = service.status === "active" && service.branchEnabled;
  return <Card className={styles.serviceCard}>
    <div className={styles.serviceHeading}>
      <div><p className="eyebrow">{service.categoryName}</p><h3>{service.name}</h3><p className="page-description">{service.description || "No description"}</p></div>
      <Badge tone={available ? "green" : service.status === "inactive" ? "neutral" : "amber"}>{available ? "Available" : service.status === "inactive" ? "Inactive" : "Not offered here"}</Badge>
    </div>
    <div className={styles.serviceSummary}>
      <span><b>{formatMoney(effectivePrice, service.currency)}</b><small>{service.priceOverrideAmount === null ? "Base price" : "Branch price"}</small></span>
      <span><b>{effectiveDuration} min</b><small>Duration · {service.bufferMinutes} min buffer</small></span>
      <span><b>{service.assignedStaffIds.length}</b><small>Eligible providers</small></span>
    </div>
    {data.canManageServices && <details className={styles.serviceDetails}><summary>Edit organization-wide service</summary><ServiceDefinitionForm service={service} categories={data.categories}/></details>}
    {data.canManageBranchServices && <details className={styles.serviceDetails}><summary>Branch availability and pricing</summary><BranchAvailabilityForm service={service} currency={data.currency}/></details>}
    {data.canAssignStaff && <details className={styles.serviceDetails}><summary>Assign eligible providers</summary><ServiceStaffForm service={service} providers={data.providers}/></details>}
  </Card>;
}

export function ServiceCatalogWorkspace({ data }: { data: ServiceCatalogData }) {
  return <div className={styles.workspace}>
    <div className={styles.catalogTop}>
      <CategoryPanel data={data}/>
      {data.canManageServices && <ServiceCreateForm data={data}/>}
      {data.canAddProviders && <ProviderSetupForm/>}
    </div>
    <section aria-labelledby="service-list-title">
      <div className="section-heading"><div><h2 id="service-list-title">Services at {data.branchName}</h2><p>Branch availability and overrides are scoped to your active branch.</p></div><Badge tone="violet">{data.services.length} services</Badge></div>
      {data.services.length === 0
        ? <EmptyState title="No services configured" description="Create a service to make it available to this branch."/>
        : <div className={styles.serviceList}>{data.services.map((service) => <ServiceCard key={service.id} service={service} data={data}/>)}</div>}
      <p className={styles.scopeNote}>Showing the live catalogue for {data.organizationName} · {data.branchName}. Prices use {data.currency} and are stored as decimal-safe values.</p>
    </section>
  </div>;
}
