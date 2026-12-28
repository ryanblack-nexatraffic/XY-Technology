import type { Metadata } from "next";
import { DataTable } from "@/components/data-table";
import { NewTaskButton, TaskActions } from "@/components/features/tasks";
import { Filters } from "@/components/filters";
import { Segmented } from "@/components/segmented";
import { Card, cx, Empty, PageHeader, Status, TextLink } from "@/components/ui";
import { hrefWith } from "@/components/data-table";
import { matchAny, params, sorting, type Search } from "@/lib/query";
import { page, read, readPage } from "@/lib/session";
import type { Dashboard, Task } from "@/lib/types";

export const metadata: Metadata = { title: "Tasks" };

export default async function TasksPage({ searchParams }: { searchParams: Search }) {
  const s = await page("admin", "sales");
  const { get, getId, page: pageNo, from, to } = await params(searchParams);
  const admin = s.user.role === "admin";
  const query = { state: get("state"), q: get("q"), type: get("type"), member: getId("member"), sort: get("sort") };
  let q = s.client.from("task_list").select("*", { count: "exact" });
  if (query.state === "Open" || !query.state) q = q.eq("done", false);
  else if (query.state !== "All") q = q.eq("state", query.state);
  if (query.q) q = q.or(matchAny(["title", "code", "lead_name"], query.q));
  if (query.type) q = q.eq("type", query.type);
  if (admin && query.member) q = q.eq("assigned_to", query.member);
  const order = sorting(query.sort, ["due_on", "title", "type"], "due_on");
  const [d, rows] = await Promise.all([read<Dashboard>(s.client.rpc("dashboard")), readPage<Task>(q.order(order.column, { ascending: order.ascending }).order("id").range(from, to))]);
  const t = d.tasks, none = t.pending + t.completed === 0;
  const tab = (value: string, label: string, count?: number) => ({ href: hrefWith("/tasks", query, { state: value }), label, count, active: (query.state || "Open") === (value || "Open") });
  return (
    <>
      <PageHeader title={admin ? "Tasks" : "My Tasks"} description="Calls, meetings and follow-ups, soonest first."><NewTaskButton /></PageHeader>
      <Card flush>
        <div className="px-3 pt-3"><Segmented label="Task status" items={[tab("", "Pending", t.pending), tab("Today", "Due today", t.today), tab("Overdue", "Overdue", t.overdue), tab("Completed", "Completed", t.completed), tab("All", "All")]} /></div>
        <Filters search="Search tasks" keep={["state"]} choices={[{ name: "type", label: "Type", options: ["Call", "Meeting", "Follow-up"].map((v) => ({ value: v, label: v })) }, ...(admin ? [{ name: "member", label: "Assigned to", options: s.members.filter((m) => m.role !== "operations").map((m) => ({ value: m.id, label: m.full_name })) }] : [])]} />
        <DataTable rows={rows.rows} caption="Tasks" nav={{ path: "/tasks", query, sort: query.sort || "due_on", page: pageNo, total: rows.total }}
          empty={none ? <Empty title="No tasks yet" action={<NewTaskButton />}>Plan your next call or meeting. Won deals add their own follow-up.</Empty> : <Empty title="Nothing here">No tasks match this view.</Empty>}
          columns={[
            { key: "title", header: "Task", sort: "title", cell: (x) => <span className={cx("block max-w-md", x.done && "text-muted line-through")}>{x.title}</span> },
            { key: "type", header: "Type", sort: "type", cell: (x) => x.type },
            { key: "due", header: "Due", sort: "due_on", cell: (x) => <span className="inline-flex flex-wrap items-center justify-end gap-2">{s.format.date(x.due_on)}<Status value={x.state} /></span> },
            { key: "lead", header: "Lead", cell: (x) => (x.lead_id ? <TextLink href={`/leads/${x.lead_id}`}>{x.lead_name}</TextLink> : null) },
            ...(admin ? [{ key: "member", header: "Assigned to", cell: (x: Task) => s.memberName(x.assigned_to) }] : []),
            { key: "actions", header: "", cell: (x) => <TaskActions task={x} /> },
          ]} />
      </Card>
    </>
  );
}
