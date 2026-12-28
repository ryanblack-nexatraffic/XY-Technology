import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DataTable, hrefWith } from "@/components/data-table";
import { AssignJob } from "@/components/features/jobs";
import { Filters } from "@/components/filters";
import { Segmented } from "@/components/segmented";
import { Badge, Card, Empty, Meter, PageHeader, StageBadge, TextLink } from "@/components/ui";
import { matchAny, params, sorting, type Search } from "@/lib/query";
import { page, read, readPage } from "@/lib/session";
import type { Dashboard, Job } from "@/lib/types";

export const metadata: Metadata = { title: "Operations" };
const PER_COLUMN = 40;

export default async function OperationsPage({ searchParams }: { searchParams: Search }) {
  const s = await page("admin", "operations", "sales");
  if (s.user.role === "sales") redirect("/sales");
  const { get, getId, page: pageNo, from, to } = await params(searchParams);
  const admin = s.user.role === "admin", board = get("view") === "board", f = s.format;
  const query = { view: get("view"), q: get("q"), stage: get("stage"), member: get("member") === "none" ? "none" : getId("member"), show: get("show"), sort: get("sort") };
  const base = () => {
    let q = s.client.from("job_list").select("*", { count: "exact" });
    if (query.q) q = q.or(matchAny(["code", "service_name", "service_code"], query.q));
    if (admin && query.member === "none") q = q.is("assigned_to", null); else if (admin && query.member) q = q.eq("assigned_to", query.member);
    if (query.show === "overdue") q = q.eq("overdue", true);
    return q;
  };
  const d = await read<Dashboard>(s.client.rpc("dashboard"));
  const order = sorting(query.sort, ["code", "service_name", "stage_position", "progress", "due_on", "updated_at"], "-updated_at");
  let rows: { rows: Job[]; total: number } | null = null, columns: { id: string; name: string; total: number; jobs: Job[] }[] = [];
  if (board) columns = await Promise.all(d.stages.filter((st) => admin || !["new", "submitted"].includes(st.kind)).map(async (st) => {
    const r = await readPage<Job>(base().eq("stage_id", st.id).order("due_on", { nullsFirst: false }).limit(PER_COLUMN));
    return { id: st.id, name: st.name, total: r.total, jobs: r.rows };
  }));
  else { let q = base(); if (query.stage) q = q.eq("stage", query.stage); rows = await readPage<Job>(q.order(order.column, { ascending: order.ascending, nullsFirst: false }).order("id").range(from, to)); }

  return (
    <>
      <PageHeader title={admin ? "Operations" : "My Assigned Work"} description={admin ? "Assign jobs and follow them to completion." : "Everything assigned to you, with its due date."} />
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <Segmented label="View" items={[{ href: hrefWith("/operations", query, { view: "" }), label: "List", active: !board }, { href: hrefWith("/operations", query, { view: "board", stage: "" }), label: "Board", active: board }]} />
        <p className="text-[13px] text-muted">{d.jobs.open} open{d.jobs.overdue > 0 && <>, <Link className="text-bad underline-offset-4 hover:underline" href="/operations?show=overdue">{d.jobs.overdue} overdue</Link></>}{admin && d.jobs.unassigned > 0 && <>, <Link className="text-warn underline-offset-4 hover:underline" href="/operations?member=none">{d.jobs.unassigned} unassigned</Link></>}</p>
      </div>
      <Card flush className={board ? "mb-4" : ""}>
        {!board && <div className="px-3 pt-3"><Segmented label="Status" items={[{ href: hrefWith("/operations", query, { stage: "" }), label: "All", count: d.jobs.total, active: !query.stage }, ...d.stages.filter((st) => st.count > 0 || st.name === query.stage).map((st) => ({ href: hrefWith("/operations", query, { stage: st.name }), label: st.name, count: st.count, active: query.stage === st.name }))]} /></div>}
        <Filters search="Search jobs" keep={["view", "stage"]} choices={[{ name: "show", label: "Show", options: [{ value: "overdue", label: "Overdue only" }] }, ...(admin ? [{ name: "member", label: "Assigned to", options: [{ value: "none", label: "Unassigned" }, ...s.members.filter((m) => m.role === "operations").map((m) => ({ value: m.id, label: m.full_name }))] }] : [])]} />
        {rows && <DataTable rows={rows.rows} caption="Jobs" nav={{ path: "/operations", query, sort: query.sort || "-updated_at", page: pageNo, total: rows.total }}
          empty={d.jobs.total ? <Empty title="No jobs match these filters">Try a different search, or clear the filters.</Empty> : <Empty title={admin ? "No jobs yet" : "Nothing assigned to you yet"}>{admin ? "Every new sale creates a job here, ready to assign." : "Your Admin assigns work to you. You will see it here and in your notifications."}</Empty>}
          columns={[
            { key: "code", header: "Job", sort: "code", cell: (j) => <span><TextLink href={`/operations/${j.id}`} className="whitespace-nowrap">{j.code}</TextLink><span className="block text-xs text-muted">Sold {f.date(j.sold_at)}</span></span> },
            { key: "service", header: "Service", sort: "service_name", cell: (j) => j.service_name },
            { key: "stage", header: "Status", sort: "stage_position", cell: (j) => <StageBadge name={j.stage} kind={j.stage_kind} overdue={j.overdue} /> },
            { key: "progress", header: "Progress", sort: "progress", cell: (j) => <span className="inline-flex items-center gap-2.5"><span className="w-20"><Meter value={j.progress} label={`${j.code} progress`} /></span><span className="w-9 text-right tabular-nums">{j.progress}%</span></span> },
            { key: "due", header: "Due", sort: "due_on", cell: (j) => (j.due_on ? f.date(j.due_on) : <span className="text-muted">Not set</span>) },
            admin ? { key: "assigned", header: "Assigned to", cell: (j) => <AssignJob key={j.assigned_to} job={j} compact /> } : { key: "seller", header: "Sales member", cell: (j) => s.memberName(j.sales_owner_id) },
          ]} />}
      </Card>
      {board && (
        <div className="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-4 sm:mx-0 sm:px-0" role="group" aria-label="Jobs by status">
          {columns.map((c) => (
            <section key={c.id} aria-label={`${c.name}, ${c.total}`} className="flex w-[260px] shrink-0 snap-start flex-col rounded-card bg-sunken p-2">
              <h2 className="flex items-center justify-between px-2 pb-2 pt-1 text-[13px] font-medium">{c.name}<span className="tabular-nums text-muted">{c.total}</span></h2>
              <ul className="flex min-h-24 flex-col gap-2">
                {c.jobs.map((j) => (
                  <li key={j.id}><Link href={`/operations/${j.id}`} className="block rounded-[10px] border border-line bg-surface p-3 shadow-card transition-colors hover:border-line-strong">
                    <span className="flex items-start justify-between gap-2"><span className="font-medium [overflow-wrap:anywhere]">{j.service_name}</span>{j.overdue && <Badge tone="bad">Overdue</Badge>}</span>
                    <span className="mt-0.5 block text-xs text-muted">{j.code}</span><span className="mb-1.5 mt-3 flex justify-between text-xs text-muted"><span>{admin ? s.memberName(j.assigned_to) : j.due_on ? `Due ${f.date(j.due_on)}` : "No due date"}</span><span className="tabular-nums">{j.progress}%</span></span><Meter value={j.progress} label={`${j.code} progress`} />
                  </Link></li>
                ))}
                {!c.jobs.length && <li className="px-2 py-6 text-center text-[13px] text-muted">No jobs</li>}
                {c.total > c.jobs.length && <li className="px-2 py-2 text-center text-[13px]"><Link className="text-brand-ink underline-offset-4 hover:underline" href={`/operations?stage=${encodeURIComponent(c.name)}`}>See all {c.total}</Link></li>}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
