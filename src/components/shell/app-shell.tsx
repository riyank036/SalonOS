"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, Icon, type IconName } from "@/components/ui/primitives";
import { signOutAction } from "@/modules/identity-access/application/auth.actions";
import { switchBranchContextAction, switchOrganizationContextAction } from "@/modules/identity-access/application/context.actions";
import type { TenantContext } from "@/modules/identity-access/application/tenant-context";

const navigation: Array<{ label: string; href: string; icon: IconName }> = [
  { label: "Overview", href: "/dashboard", icon: "grid" },
  { label: "Appointments", href: "/appointments", icon: "calendar" },
  { label: "Walk-ins", href: "/walk-ins", icon: "clock" },
  { label: "Customers", href: "/customers", icon: "users" },
  { label: "Services", href: "/services", icon: "scissors" },
  { label: "Staff", href: "/staff", icon: "users" },
  { label: "Point of sale", href: "/pos", icon: "receipt" },
  { label: "Inventory", href: "/inventory", icon: "box" },
  { label: "Memberships", href: "/memberships", icon: "sparkle" },
  { label: "Reports", href: "/reports", icon: "chart" },
];

export function BrandMark() { return <div className="brand"><span className="brand-mark"><i/><i/><i/></span><span>SalonOS <b>AI</b></span></div>; }

export function AppShell({ children, context }: { children: React.ReactNode; context: TenantContext }) {
  const [open, setOpen] = useState(false);
  const [branchMenuOpen, setBranchMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const path = usePathname();
  useEffect(() => {
    const closeMenus = (event: KeyboardEvent) => { if (event.key === "Escape") { setBranchMenuOpen(false); setAccountMenuOpen(false); setOpen(false); } };
    window.addEventListener("keydown", closeMenus);
    return () => window.removeEventListener("keydown", closeMenus);
  }, []);
  return <div className="app-frame">
    <aside className={`sidebar ${open ? "sidebar--open" : ""}`} aria-label="Main navigation">
      <div className="sidebar-top"><Link href="/dashboard" onClick={() => setOpen(false)}><BrandMark/></Link><button className="icon-button mobile-only" onClick={() => setOpen(false)} aria-label="Close navigation"><Icon name="close"/></button></div>
      <div className="menu-anchor"><button className="branch-switcher" type="button" aria-expanded={branchMenuOpen} aria-haspopup="menu" onClick={() => { setBranchMenuOpen(value => !value); setAccountMenuOpen(false); }}><span className="branch-avatar">{context.branchName.slice(0, 1).toUpperCase()}</span><span><b>{context.branchName}</b><small>{context.organizationName}</small></span><Icon name="chevron" size={16}/></button>{branchMenuOpen && <div className="menu-popover" role="menu" aria-label="Choose active branch"><strong>Branches</strong>{context.branches.map((branch) => <form action={switchBranchContextAction} key={branch.id}><input type="hidden" name="organizationId" value={context.organizationId}/><input type="hidden" name="branchId" value={branch.id}/><button className="menu-item" role="menuitem" type="submit" aria-current={branch.id === context.branchId ? "true" : undefined}>{branch.name}</button></form>)}</div>}</div>
      <nav>{navigation.map((item) => <Link key={item.href} href={item.href} className={path === item.href ? "nav-item nav-item--active" : "nav-item"} onClick={() => setOpen(false)}><Icon name={item.icon} size={19}/><span>{item.label}</span></Link>)}</nav>
      <div className="sidebar-bottom"><Link href="/settings" className={path === "/settings" ? "nav-item nav-item--active" : "nav-item"}><Icon name="settings" size={19}/><span>Settings</span></Link><div className="sidebar-help"><span className="help-dot">?</span><span><b>Need a hand?</b><small>Visit help centre</small></span></div></div>
    </aside>
    {open && <button className="nav-scrim" onClick={() => setOpen(false)} aria-label="Close navigation overlay"/>}
    <main className="main"><header className="topbar"><button className="icon-button mobile-menu" onClick={() => setOpen(true)} aria-label="Open navigation"><Icon name="menu"/></button><div className="global-search"><Icon name="search" size={18}/><span>Search customers, appointments or invoices</span><kbd>⌘ K</kbd></div><div className="topbar-actions"><button className="icon-button" aria-label="Notifications"><Icon name="bell" size={19}/><i className="notification-dot"/></button><div className="menu-anchor"><button className="account account-button" type="button" aria-expanded={accountMenuOpen} aria-haspopup="menu" onClick={() => { setAccountMenuOpen(value => !value); setBranchMenuOpen(false); }}><span className="avatar">{context.displayName.slice(0, 2).toUpperCase()}</span><span className="account-name"><b>{context.displayName}</b><small>{context.role.replaceAll("_", " ")}</small></span><Icon name="chevron" size={15}/></button>{accountMenuOpen && <div className="menu-popover menu-popover--right" role="menu" aria-label="Account and organization"><strong>Organizations</strong>{context.organizations.map((organization) => <form action={switchOrganizationContextAction} key={organization.id}><input type="hidden" name="organizationId" value={organization.id}/><button className="menu-item" role="menuitem" type="submit" aria-current={organization.id === context.organizationId ? "true" : undefined}>{organization.name}</button></form>)}<form action={signOutAction}><button className="menu-item menu-item--danger" role="menuitem" type="submit">Sign out</button></form></div>}</div></div></header>{children}</main>
    <div className="mobile-tabs">{navigation.slice(0, 5).map((item) => <Link key={item.href} href={item.href} className={path === item.href ? "mobile-tab mobile-tab--active" : "mobile-tab"}><Icon name={item.icon} size={19}/><span>{item.label}</span></Link>)}</div>
  </div>;
}

export function PageHeader({ eyebrow = "Workspace", title, description, action }: { eyebrow?: string; title: string; description?: string; action?: string }) {
  return <div className="page-header"><div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1>{description && <p className="page-description">{description}</p>}</div>{action && <Button><Icon name="plus" size={18}/>{action}</Button>}</div>;
}
