import Link from "next/link";
import type { ReactNode } from "react";
import { MonthColumns, RankedBars } from "@/components/charts";
import { DataTable } from "@/components/data-table";
import { TaskList } from "@/components/features/tasks";
import { Card, cx, Empty, LinkButton, Meter, PageHeader, StageBadge, Stats, Status, TextLink } from "@/components/ui";
import { percent, profit } from "@/lib/calc";
import { plural } from "@/lib/format";
import { read, type Session } from "@/lib/session";
import { HOT_SCORE, LEAD_STAGES, type Dashboard, type Job, type Lead, type Quote, type Sale, type Task } from "@/lib/types";

type Props = { s: Session; d: Dashboard };
const day = (s: Session) => new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${s.today}T00:00:00Z`));

function CountList({ items }: { items: { label: string; value: number; href: string; bad?: boolean }[] }) {
  const max = Math.max(...items.map((i) => i.value), 1);
  return (
    <ul className="space-y-1">{items.map((i) => (
      <li key={i.label}><Link href={i.href} className="grid min-h-9 grid-cols-[minmax(0,1fr)_96px_36px] items-center gap-3 rounded-control px-2 -mx-2 hover:bg-sunken"><span className="truncate">{i.label}</span><span aria-hidden className={cx("h-2 rounded-r-[4px]", i.bad ? "bg-bad" : "bg-brand")} style={{ width: i.value ? `max(3px, ${(i.value / max) * 100}%)` : 0 }} /><span className="text-right tabular-nums">{i.value}</span></Link></li>
    ))}</ul>
  );
}
function Attention({ items }: { items: { label: ReactNode; href: string; tone: "bad" | "warn" }[] }) {
  if (!items.length) return null;
  return (
    <section aria-label="Needs attention" className="mb-5 flex flex-wrap gap-2">
      {items.map((i) => <Link key={i.href} href={i.href} className={cx("inline-flex min-h-11 items-center rounded-control px-4 text-[13px] font-medium underline-offset-4 hover:underline sm:min-h-10", i.tone === "bad" ? "bg-bad-soft text-bad" : "bg-warn-soft text-warn")}>{i.label}</Link>)}
    </section>
  );
}

export async function AdminDashboard({ s, d }: Props) {
  const f = s.format, incl = s.settings.pnl_includes_tax, p = profit({ gross: d.sales.total, taxable: d.sales.taxable }, d.expenses, incl), target = s.settings.company_monthly_target;
  const targets = await read<{ id: string; full_name: string; monthly_target: number; active: boolean }[]>(s.client.from("profiles").select("id,full_name,monthly_target,active").eq("role", "sales").order("full_name"));
  const team = targets.map((m) => ({ ...m, ...(d.by_member.find((b) => b.id === m.id) ?? { count: 0, amount: 0, month: 0 }) })).filter((m) => m.active || m.amount > 0).sort((a, b) => b.month - a.month);
  const late = Object.entries(d.overdue_by_member).map(([id, n]) => `${s.memberName(id)} (${n})`).join(", ");
  const setup = [
    { done: s.members.some((m) => m.role === "sales"), label: "Add a sales member", href: "/members" }, { done: s.members.some((m) => m.role === "operations"), label: "Add an operations member", href: "/members" },
  ];
  const services = d.sales.count ? 1 : (await read<{ id: string }[]>(s.client.from("services").select("id").limit(1))).length;
  const todo = [{ done: services > 0, label: "Add your services", href: "/services" }, ...setup].filter((x) => !x.done);
  return (
    <>
      <PageHeader title="Dashboard" description={day(s)} />
      {todo.length > 0 && <Card className="mb-5" title="Finish getting started" description="Sales members can start selling once these are in place."><div className="flex flex-wrap gap-2">{todo.map((t) => <LinkButton key={t.label} href={t.href}>{t.label}</LinkButton>)}</div></Card>}
      <Attention items={[
        ...(d.jobs.overdue ? [{ label: `${plural(d.jobs.overdue, "job")} overdue`, href: "/operations?show=overdue", tone: "bad" as const }] : []),
        ...(d.tasks.overdue ? [{ label: `${plural(d.tasks.overdue, "follow-up")} overdue: ${late}`, href: "/tasks?state=Overdue", tone: "bad" as const }] : []),
        ...(d.jobs.unassigned ? [{ label: `${plural(d.jobs.unassigned, "job")} to assign`, href: "/operations?member=none", tone: "warn" as const }] : []),
        ...(d.expenses.pending_count ? [{ label: `${plural(d.expenses.pending_count, "expense")} to approve`, href: "/expenses?status=Pending", tone: "warn" as const }] : []),
      ]} />
      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="Sales by month" description="Including tax, last 12 months" className="lg:col-span-2"><MonthColumns data={d.months} /></Card>
        <Card title="Finance" description="All time">
          <p className="text-[13px] text-muted">{p.result < 0 ? "Net loss" : "Net profit"}</p><p className={cx("text-2xl font-semibold tabular-nums tracking-tight [overflow-wrap:anywhere]", p.result < 0 && "text-bad")}>{f.money(p.result)}</p>
          <dl className="mt-4 space-y-2.5 text-[13px]">{([["Revenue", f.money(p.revenue)], ["Approved expenses", f.money(p.expenses)], ["Margin", p.revenue ? `${p.margin.toFixed(1)}%` : "None yet"], ["Received", f.money(d.sales.received)], ["Pending from customers", f.money(d.sales.pending)]] as const).map(([k, v]) => <div key={k} className="flex justify-between gap-4"><dt className="text-muted">{k}</dt><dd className="tabular-nums">{v}</dd></div>)}</dl>
          <p className="mt-4 text-[13px]"><TextLink href="/profit-loss">Open Profit & Loss</TextLink></p>
        </Card>
        <Stats className="sm:grid-cols-3! lg:col-span-3 xl:grid-cols-6!" items={[{ label: "Sales today", value: f.money(d.sales.today) }, { label: "Last 7 days", value: f.money(d.sales.week) }, { label: "This month", value: f.money(d.sales.month), note: target > 0 ? `${percent(d.sales.month, target)}% of target` : undefined }, { label: "This year", value: f.money(d.sales.year) }, { label: "Total sales", value: d.sales.count, href: "/sales", note: d.sales.unpaid ? `${d.sales.unpaid} not fully paid` : undefined }, { label: "Jobs completed", value: d.jobs.completed }]} />
        <Card title="Pipeline" description={`${f.money(d.leads.pipeline)} in open leads`}><CountList items={LEAD_STAGES.map((x) => ({ label: x, value: d.lead_stages[x] ?? 0, href: `/leads?view=list&stage=${encodeURIComponent(x)}` }))} /><p className="mt-4 text-[13px] text-muted">{d.leads.won + d.leads.lost ? `${percent(d.leads.won, d.leads.won + d.leads.lost)}% of decided leads were won` : "No leads decided yet"}</p></Card>
        <Card title="Operations" description={`${d.jobs.open} open`}><CountList items={[...d.stages.map((x) => ({ label: x.name, value: x.count, href: `/operations?stage=${encodeURIComponent(x.name)}` })), { label: "Overdue", value: d.jobs.overdue, href: "/operations?show=overdue", bad: true }]} /></Card>
        <Card title="Top services">{d.top_services.length ? <RankedBars data={d.top_services} /> : <p className="text-muted">Your best sellers appear after the first sale.</p>}</Card>
        <Card title="Sales team this month" className="lg:col-span-3" flush>
          <DataTable rows={team} caption="Sales members against their monthly target" empty={<Empty title="No sales members yet">Add them under Members.</Empty>} columns={[
            { key: "name", header: "Member", cell: (m) => <TextLink href={`/sales?owner=${m.id}`}>{m.full_name}</TextLink> },
            { key: "month", header: "This month", align: "right", cell: (m) => f.money(m.month) },
            { key: "target", header: "Target", align: "right", cell: (m) => (m.monthly_target ? f.money(m.monthly_target) : <span className="text-muted">Not set</span>) },
            { key: "progress", header: "Progress", cell: (m) => (m.monthly_target ? <span className="inline-flex items-center gap-2.5"><span className="w-28"><Meter value={percent(m.month, m.monthly_target)} tone={m.month >= m.monthly_target ? "good" : "brand"} label={`${m.full_name} target`} /></span><span className="w-11 text-right tabular-nums">{percent(m.month, m.monthly_target)}%</span></span> : null) },
            { key: "count", header: "All sales", align: "right", cell: (m) => m.count },
            { key: "total", header: "All time", align: "right", cell: (m) => f.money(m.amount) },
          ]} />
        </Card>
      </div>
    </>
  );
}

export async function SalesDashboard({ s, d }: Props) {
  const f = s.format, target = s.user.monthly_target;
  const [today, late, hot, quotes, due, recent] = await Promise.all([
    read<Task[]>(s.client.from("task_list").select("*").eq("state", "Today").order("due_on").limit(6)), read<Task[]>(s.client.from("task_list").select("*").eq("state", "Overdue").order("due_on").limit(6)),
    read<Lead[]>(s.client.from("lead_list").select("*").gte("score", HOT_SCORE).not("stage", "in", '("Won","Lost")').order("score", { ascending: false }).limit(5)),
    read<Quote[]>(s.client.from("quote_list").select("*").eq("status", "Sent").order("valid_until").limit(5)),
    read<Sale[]>(s.client.from("sale_list").select("*").gt("amount_pending", 0).order("sold_at").limit(5)), read<Sale[]>(s.client.from("sale_list").select("*").order("sold_at", { ascending: false }).limit(6)),
  ]);
  const tasks = [...late, ...today];
  return (
    <>
      <PageHeader title={`Hello, ${s.user.full_name.split(" ")[0]}`} description={day(s)}><LinkButton href="/leads">Leads</LinkButton><LinkButton href="/sales/new" variant="primary">New sale</LinkButton></PageHeader>
      <Attention items={[...(d.jobs.correction ? [{ label: `${plural(d.jobs.correction, "sale")} waiting for your correction`, href: `/sales?stage=${encodeURIComponent(d.stages.find((x) => x.kind === "correction")?.name ?? "")}`, tone: "bad" as const }] : []), ...(d.quotes.to_convert ? [{ label: `${plural(d.quotes.to_convert, "accepted quotation")} to turn into a sale`, href: "/quotations?status=Accepted", tone: "warn" as const }] : [])]} />
      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="To do today" className="lg:col-span-2" action={<TextLink href="/tasks" className="text-[13px]">All tasks</TextLink>}>
          {tasks.length ? <TaskList tasks={tasks} /> : <p className="text-muted">You are up to date. No follow-ups are due today.</p>}
          {d.tasks.today + d.tasks.overdue > tasks.length && <p className="mt-4 text-[13px] text-muted">{d.tasks.today + d.tasks.overdue - tasks.length} more due.</p>}
        </Card>
        <Card title="This month">
          <p className="text-2xl font-semibold tabular-nums tracking-tight">{f.money(d.sales.month)}</p>
          {target > 0 ? <><p className="mb-3 mt-1 text-[13px] text-muted">{percent(d.sales.month, target)}% of your {f.money(target)} target</p><Meter value={percent(d.sales.month, target)} tone={d.sales.month >= target ? "good" : "brand"} label="Monthly target" /></> : <p className="mt-1 text-[13px] text-muted">No target set</p>}
          <dl className="mt-5 space-y-2.5 text-[13px]">{([["Sales this month", d.sales.month_count], ["All sales", `${d.sales.count}, ${f.money(d.sales.total)}`], ["In operations", d.jobs.in_operations], ["Not completed yet", d.jobs.open], ["Completed", d.jobs.completed]] as const).map(([k, v]) => <div key={k} className="flex justify-between gap-4"><dt className="text-muted">{k}</dt><dd className="tabular-nums">{v}</dd></div>)}</dl>
        </Card>
        <Card title="Hot leads" action={<TextLink href="/leads?view=list&hot=1" className="text-[13px]">All {d.leads.hot}</TextLink>}>{hot.length ? <ul className="space-y-3">{hot.map((l) => <li key={l.id} className="flex items-center justify-between gap-3"><span className="min-w-0"><TextLink href={`/leads/${l.id}`}>{l.name}</TextLink><span className="block text-xs text-muted">{l.stage}, score {l.score}</span></span><span className="tabular-nums">{f.money(l.value)}</span></li>)}</ul> : <p className="text-muted">Leads scoring {HOT_SCORE} or more appear here.</p>}</Card>
        <Card title="Quotations awaiting a reply" action={<TextLink href="/quotations?status=Sent" className="text-[13px]">All {d.quotes.sent}</TextLink>}>{quotes.length ? <ul className="space-y-3">{quotes.map((q) => <li key={q.id} className="flex items-center justify-between gap-3"><span className="min-w-0"><TextLink href={`/quotations/${q.id}`}>{q.customer_name}</TextLink><span className={cx("block text-xs", q.expired ? "text-bad" : "text-muted")}>{q.expired ? "Expired" : "Valid until"} {f.date(q.valid_until)}</span></span><span className="tabular-nums">{f.money(q.grand_total)}</span></li>)}</ul> : <p className="text-muted">No quotations are waiting for an answer.</p>}</Card>
        <Card title="Payments pending" action={<span className="text-[13px] tabular-nums text-muted">{f.money(d.sales.pending)}</span>}>{due.length ? <ul className="space-y-3">{due.map((x) => <li key={x.id} className="flex items-center justify-between gap-3"><span className="min-w-0"><TextLink href={`/sales/${x.id}`}>{x.customer_name}</TextLink><span className="block text-xs text-muted">{x.code}</span></span><span className="tabular-nums">{f.money(x.amount_pending)}</span></li>)}</ul> : <p className="text-muted">Every sale is fully paid.</p>}</Card>
        <Card title="Recent sales" className="lg:col-span-3" flush action={<TextLink href="/sales" className="text-[13px]">All sales</TextLink>}>
          <DataTable rows={recent} caption="Recent sales" empty={<Empty title="No sales yet" action={<LinkButton href="/sales/new" variant="primary">New sale</LinkButton>}>Your latest sales and their progress appear here.</Empty>} columns={[
            { key: "code", header: "Sale", cell: (x) => <TextLink href={`/sales/${x.id}`} className="whitespace-nowrap">{x.code}</TextLink> }, { key: "customer", header: "Customer", cell: (x) => x.customer_name }, { key: "service", header: "Service", cell: (x) => x.service_name },
            { key: "total", header: "Total", align: "right", cell: (x) => f.money(x.grand_total) }, { key: "payment", header: "Payment", cell: (x) => <Status value={x.payment_status} /> }, { key: "stage", header: "Work status", cell: (x) => <StageBadge name={x.stage} kind={x.stage_kind} overdue={x.overdue} /> },
          ]} />
        </Card>
      </div>
    </>
  );
}

export async function OperationsDashboard({ s, d }: Props) {
  const f = s.format;
  const jobs = await read<Job[]>(s.client.from("job_list").select("*").neq("stage_kind", "completed").order("due_on", { nullsFirst: false }).limit(10));
  return (
    <>
      <PageHeader title={`Hello, ${s.user.full_name.split(" ")[0]}`} description={day(s)} />
      <Attention items={d.jobs.overdue ? [{ label: `${plural(d.jobs.overdue, "job")} overdue`, href: "/operations?show=overdue", tone: "bad" }] : []} />
      <Stats className="mb-5" items={[{ label: "Assigned to you", value: d.jobs.total }, { label: "Assigned today", value: d.jobs.assigned_today }, { label: "Open", value: d.jobs.open }, { label: "Completed", value: d.jobs.completed }]} />
      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="Next up" description="Open work, nearest due date first" className="lg:col-span-2" flush>
          <DataTable rows={jobs} caption="Open jobs" empty={<Empty title={d.jobs.total ? "All your work is done" : "Nothing assigned to you yet"}>New assignments appear here and in your notifications.</Empty>} columns={[
            { key: "service", header: "Job", cell: (j) => <span><TextLink href={`/operations/${j.id}`}>{j.service_name}</TextLink><span className="block text-xs text-muted">{j.code}</span></span> },
            { key: "stage", header: "Status", cell: (j) => <StageBadge name={j.stage} kind={j.stage_kind} overdue={j.overdue} /> },
            { key: "progress", header: "Progress", align: "right", cell: (j) => `${j.progress}%` }, { key: "due", header: "Due", cell: (j) => f.date(j.due_on) },
          ]} />
        </Card>
        <Card title="By status"><CountList items={d.stages.filter((x) => !["new", "submitted"].includes(x.kind)).map((x) => ({ label: x.name, value: x.count, href: `/operations?stage=${encodeURIComponent(x.name)}` }))} /></Card>
      </div>
    </>
  );
}
