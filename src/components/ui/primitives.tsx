"use client";

import { useEffect, useState, type ButtonHTMLAttributes, type HTMLAttributes, type ReactNode } from "react";

export type IconName =
  | "grid" | "calendar" | "users" | "scissors" | "receipt" | "box" | "sparkle"
  | "chart" | "settings" | "plus" | "search" | "chevron" | "bell" | "menu"
  | "close" | "arrow" | "check" | "dots" | "filter" | "clock" | "wallet";

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  const common = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
  const paths: Record<IconName, ReactNode> = {
    grid: <><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 10h18"/></>,
    users: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></>,
    scissors: <><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="m8.6 7.5 10.8 9M8.6 16.5l10.8-9"/></>,
    receipt: <><path d="M5 3h14v18l-3-2-3 2-3-2-3 2V3Z"/><path d="M8 8h8M8 12h8M8 16h5"/></>,
    box: <><path d="m21 8-9 5-9-5 9-5 9 5Z"/><path d="M3 8v8l9 5 9-5V8M12 13v8"/></>,
    sparkle: <><path d="m12 3-1.4 5.6L5 10l5.6 1.4L12 17l1.4-5.6L19 10l-5.6-1.4L12 3ZM5 17l-.7 2.3L2 20l2.3.7L5 23l.7-2.3L8 20l-2.3-.7L5 17Z"/></>,
    chart: <><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></>,
    settings: <><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-2.12 2.12-.06-.06a1.7 1.7 0 0 0-1.88-.34 1.7 1.7 0 0 0-1.04 1.56v.08h-3v-.08A1.7 1.7 0 0 0 10.66 18.7a1.7 1.7 0 0 0-1.88.34l-.06.06L6.6 16.98l.06-.06A1.7 1.7 0 0 0 7 15.04a1.7 1.7 0 0 0-1.56-1.04h-.08v-3h.08A1.7 1.7 0 0 0 7 9.96a1.7 1.7 0 0 0-.34-1.88L6.6 8.02 8.72 5.9l.06.06a1.7 1.7 0 0 0 1.88.34A1.7 1.7 0 0 0 11.7 4.74v-.08h3v.08a1.7 1.7 0 0 0 1.04 1.56 1.7 1.7 0 0 0 1.88-.34l.06-.06 2.12 2.12-.06.06A1.7 1.7 0 0 0 19.4 10a1.7 1.7 0 0 0 1.56 1.04h.08v3h-.08A1.7 1.7 0 0 0 19.4 15Z"/></>,
    plus: <path d="M12 5v14M5 12h14"/>, search: <><circle cx="11" cy="11" r="6"/><path d="m20 20-4-4"/></>, chevron: <path d="m8 10 4 4 4-4"/>, bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></>,
    menu: <path d="M4 6h16M4 12h16M4 18h16"/>, close: <path d="m6 6 12 12M18 6 6 18"/>, arrow: <path d="M5 12h14m-5-5 5 5-5 5"/>, check: <path d="m5 12 4 4L19 6"/>, dots: <path d="M5 12h.01M12 12h.01M19 12h.01"/>, filter: <><path d="M4 5h16M7 12h10M10 19h4"/></>, clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>, wallet: <><path d="M4 6h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Z"/><path d="M16 13h4M4 6V4h12"/></>,
  };
  return <svg {...common}>{paths[name]}</svg>;
}

export function Button({ children, className = "", variant = "primary", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost" | "danger" }) {
  return <button className={`button button--${variant} ${className}`} {...props}>{children}</button>;
}

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "green" | "amber" | "violet" | "rose" | "blue" }) {
  return <span className={`badge badge--${tone}`}>{children}</span>;
}

export function Card({ children, className = "", ...props }: HTMLAttributes<HTMLDivElement>) {
  return <section className={`card ${className}`} {...props}>{children}</section>;
}

export function FormField({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
}

export function DataTable({ children, label }: { children: ReactNode; label: string }) {
  return <div className="table-wrap"><table className="data-table" aria-label={label}>{children}</table></div>;
}

export function Dialog({ triggerLabel, title, description, children }: { triggerLabel: string; title: string; description?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, []);
  return <><Button type="button" onClick={() => setOpen(true)}>{triggerLabel}</Button>{open && <div className="dialog-backdrop" role="presentation" onMouseDown={() => setOpen(false)}><section className="dialog" role="dialog" aria-modal="true" aria-labelledby="preview-dialog-title" onMouseDown={(event) => event.stopPropagation()}><div className="dialog-heading"><div><h2 id="preview-dialog-title">{title}</h2>{description && <p>{description}</p>}</div><button className="icon-button" type="button" onClick={() => setOpen(false)} aria-label="Close dialog"><Icon name="close"/></button></div>{children}<div className="dialog-actions"><Button variant="secondary" type="button" onClick={() => setOpen(false)}>Cancel</Button><Button type="button" onClick={() => setOpen(false)}>Preview action</Button></div></section></div>}</>;
}

export function MetricCard({ label, value, change, tone = "violet" }: { label: string; value: string; change: string; tone?: "violet" | "green" | "amber" | "blue" }) {
  return <Card className="metric-card"><div className={`metric-icon metric-icon--${tone}`}><Icon name="chart" size={18}/></div><p>{label}</p><strong>{value}</strong><span className="metric-change">{change}</span></Card>;
}

export function PreviewNotice() {
  return <div className="preview-notice"><Icon name="sparkle" size={16}/><span><strong>Design preview</strong> — sample content only. Nothing here is live business data.</span></div>;
}

export function EmptyState({ title, description, action }: { title: string; description: string; action?: string }) {
  return <div className="state state--empty"><div className="state-symbol"><Icon name="sparkle"/></div><h3>{title}</h3><p>{description}</p>{action && <Button variant="secondary">{action}</Button>}</div>;
}

export function ErrorState({ title = "Something needs attention", description = "This preview shows how an actionable error state is presented." }: { title?: string; description?: string }) {
  return <div className="state state--error"><div className="state-symbol">!</div><h3>{title}</h3><p>{description}</p><Button variant="secondary">Try again</Button></div>;
}

export function SuccessState({ title = "Changes saved", description = "This is a preview confirmation state; no data has been changed." }: { title?: string; description?: string }) {
  return <div className="state state--success"><div className="state-symbol"><Icon name="check"/></div><h3>{title}</h3><p>{description}</p></div>;
}

export function LoadingRows() {
  return <div className="loading-rows" aria-label="Loading preview"><i/><i/><i/></div>;
}
