import "server-only";
import { read, session } from "./session";
import type { Expense, Job, Quote, Sale, Task } from "./types";

export type Notification = { id: string; title: string; detail: string; href: string; tone: "bad" | "warn" | "brand" };
const LIMIT = 15;

/** What needs this member's attention now. Built from live records, so nothing has to be marked as read. */
export async function notifications(): Promise<{ items: Notification[]; total: number }> {
  const { client, user, settings, format, memberName } = await session();
  if (!settings.setup_completed_at) return { items: [], total: 0 };
  const on = settings.automations;
  const jobs = (filter: "overdue" | "correction" | "assigned" | "unassigned") => {
    const q = client.from("job_list").select("*").order("updated_at", { ascending: false }).limit(LIMIT);
    return read<Job[]>(filter === "overdue" ? q.eq("overdue", true) : filter === "unassigned" ? q.is("assigned_to", null).neq("stage_kind", "completed") : q.eq("stage_kind", filter));
  };
  const tasks = (state: string) => read<Task[]>(client.from("task_list").select("*").eq("state", state).order("due_on").limit(LIMIT));
  const job = (list: Job[], title: string, tone: Notification["tone"], key: string, detail = (j: Job) => `${j.code}, ${j.service_name}`) =>
    list.map((j) => ({ id: `${key}-${j.id}`, title, detail: detail(j), href: `/operations/${j.id}`, tone }));

  let items: Notification[] = [];
  if (user.role === "operations") {
    const [late, fresh] = await Promise.all([jobs("overdue"), jobs("assigned")]);
    items = [...job(late, "Job is overdue", "bad", "late"), ...job(fresh, "New work assigned to you", "brand", "new")];
  } else if (user.role === "sales") {
    const [late, today, corrections, quotes, due] = await Promise.all([
      tasks("Overdue"), tasks("Today"), jobs("correction"),
      read<Quote[]>(client.from("quote_list").select("*").eq("status", "Accepted").gt("unsold_count", 0).limit(LIMIT)),
      on.payment_reminder === false ? [] : read<Sale[]>(client.from("sale_list").select("*").gt("amount_pending", 0).order("sold_at").limit(LIMIT)),
    ]);
    items = [
      ...late.map((t) => ({ id: `t-${t.id}`, title: "Follow-up is overdue", detail: `${t.title}, due ${format.date(t.due_on)}`, href: "/tasks?state=Overdue", tone: "bad" as const })),
      ...job(corrections, "Correction requested", "bad", "fix", (j) => `${j.sale_code}, ${j.service_name}`),
      ...quotes.map((q) => ({ id: `q-${q.id}`, title: "Accepted quotation needs a sale", detail: `${q.code}, ${q.customer_name}`, href: `/quotations/${q.id}`, tone: "warn" as const })),
      ...today.map((t) => ({ id: `t-${t.id}`, title: "Due today", detail: t.title, href: "/tasks?state=Today", tone: "warn" as const })),
      ...due.map((s) => ({ id: `p-${s.id}`, title: "Payment pending", detail: `${s.customer_name}, ${format.money(s.amount_pending)}`, href: `/sales/${s.id}`, tone: "warn" as const })),
    ];
  } else {
    const [late, unassigned, overdue, corrections, expenses] = await Promise.all([
      on.overdue_notice === false ? [] : tasks("Overdue"), jobs("unassigned"), jobs("overdue"), jobs("correction"),
      read<Expense[]>(client.from("expenses").select("*").eq("status", "Pending").order("created_at", { ascending: false }).limit(LIMIT)),
    ]);
    items = [
      ...job(overdue, "Job is overdue", "bad", "late", (j) => `${j.code}, ${memberName(j.assigned_to)}`),
      ...job(corrections, "Waiting for a correction", "bad", "fix"),
      ...late.map((t) => ({ id: `t-${t.id}`, title: "Follow-up is overdue", detail: `${memberName(t.assigned_to)}: ${t.title}`, href: "/tasks?state=Overdue", tone: "bad" as const })),
      ...job(unassigned, "Job needs an assignee", "warn", "open"),
      ...expenses.map((e) => ({ id: `e-${e.id}`, title: "Expense waiting for approval", detail: `${e.vendor}, ${format.money(e.total)}`, href: "/expenses?status=Pending", tone: "warn" as const })),
    ];
  }
  return { items: items.slice(0, 40), total: items.length };
}
