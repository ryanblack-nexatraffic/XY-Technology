import type { Role } from "./types";

export type NavItem = { href: string; label: string; icon: string };
export type NavGroup = { title?: string; items: NavItem[] };
const n = (href: string, label: string, icon: string): NavItem => ({ href, label, icon });

export const NAV: Record<Role, NavGroup[]> = {
  admin: [
    { items: [n("/dashboard", "Dashboard", "home"), n("/search", "Search", "search"), n("/assistant", "AI Assistant", "ai")] },
    { title: "Customers", items: [n("/leads", "Leads & Pipeline", "leads"), n("/customers", "Customers 360", "customers"), n("/quotations", "Quotations", "quotes"), n("/tasks", "Tasks", "tasks")] },
    { title: "Work", items: [n("/sales", "Sales", "sales"), n("/operations", "Operations", "operations"), n("/services", "Services & Products", "services"), n("/schemes", "Government Schemes", "schemes")] },
    { title: "Finance", items: [n("/expenses", "Expenses", "expenses"), n("/profit-loss", "Profit & Loss", "profit"), n("/reports", "Reports", "reports")] },
    { title: "Control", items: [n("/members", "Members", "members"), n("/alerts", "Alerts", "alerts"), n("/automation", "Automation", "automation"), n("/audit", "Audit Log", "audit"), n("/settings", "Settings", "settings")] },
  ],
  sales: [
    { items: [n("/dashboard", "Dashboard", "home"), n("/assistant", "AI Assistant", "ai")] },
    { title: "Customers", items: [n("/leads", "My Leads", "leads"), n("/customers", "My Customers", "customers"), n("/quotations", "Quotations", "quotes"), n("/tasks", "My Tasks", "tasks")] },
    { title: "Sales", items: [n("/sales/new", "New Sale", "new"), n("/sales", "My Sales", "sales")] },
  ],
  operations: [{ items: [n("/dashboard", "Dashboard", "home"), n("/operations", "My Assigned Work", "operations")] }],
};

export type SearchHit = { kind: string; id: string; code: string; title: string; detail: string };
export const KIND_LABEL: Record<string, string> = { sale: "Sales", job: "Operations", lead: "Leads", customer: "Customers", quote: "Quotations", expense: "Expenses", service: "Services", member: "Members" };

/** Where a search result opens. Null when this role has no page for it. */
export function hitHref(hit: Pick<SearchHit, "kind" | "id" | "code" | "title">, role: Role): string | null {
  const q = encodeURIComponent;
  if (role === "operations") return hit.kind === "job" ? `/operations/${hit.id}` : null;
  switch (hit.kind) {
    case "sale": return `/sales/${hit.id}`;
    case "job": return `/operations/${hit.id}`;
    case "lead": return `/leads/${hit.id}`;
    case "customer": return `/customers/${hit.id}`;
    case "quote": return `/quotations/${hit.id}`;
    case "service": return role === "admin" ? `/services?q=${q(hit.code)}` : `/sales/new?service=${hit.id}`;
    case "expense": return role === "admin" ? `/expenses?q=${q(hit.code)}` : null;
    case "member": return role === "admin" ? `/members?q=${q(hit.title)}` : null;
    default: return null;
  }
}
