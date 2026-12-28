import type { Metadata } from "next";
import { DataTable } from "@/components/data-table";
import { Filters } from "@/components/filters";
import { Card, Empty, PageHeader } from "@/components/ui";
import { matchAny, params, type Search } from "@/lib/query";
import { auditText } from "@/lib/rules";
import { page, readPage } from "@/lib/session";

export const metadata: Metadata = { title: "Audit Log" };
type Entry = { id: number; actor_name: string; action: string; record_ref: string; old_value: string; new_value: string; created_at: string };

export default async function AuditPage({ searchParams }: { searchParams: Search }) {
  const s = await page("admin");
  const { get, getId, page: pageNo, from, to } = await params(searchParams);
  const query = { q: get("q"), member: getId("member"), sort: get("sort") };
  let q = s.client.from("audit_log").select("*", { count: "exact" });
  if (query.q) q = q.or(matchAny(["action", "record_ref", "old_value", "new_value", "actor_name"], query.q));
  if (query.member) q = q.eq("actor_id", query.member);
  const rows = await readPage<Entry>(q.order("id", { ascending: query.sort === "id" }).range(from, to));
  const none = <span className="text-muted">None</span>;
  return (
    <>
      <PageHeader title="Audit Log" description="A permanent record of important changes. Nobody can edit or delete it from the app." />
      <Card flush>
        <Filters search="Search the log" choices={[{ name: "member", label: "Member", options: s.members.map((m) => ({ value: m.id, label: m.full_name })) }]} />
        <DataTable rows={rows.rows.map((x) => ({ ...x, ...auditText(x) }))} caption="Audit log" nav={{ path: "/audit", query, sort: query.sort || "-id", page: pageNo, total: rows.total }} empty={<Empty title="Nothing to show">No entries match this search.</Empty>}
          columns={[
            { key: "action", header: "Action", cell: (x) => <span className="font-medium">{x.action}</span> },
            { key: "record", header: "Record", cell: (x) => <span className="[overflow-wrap:anywhere]">{x.record}</span> },
            { key: "old", header: "Before", cell: (x) => (x.before ? <span className="[overflow-wrap:anywhere]">{x.before}</span> : none) },
            { key: "new", header: "After", cell: (x) => (x.after ? <span className="[overflow-wrap:anywhere]">{x.after}</span> : none) },
            { key: "who", header: "Member", cell: (x) => x.actor_name },
            { key: "when", header: "When", sort: "id", cell: (x) => <span className="whitespace-nowrap">{s.format.dateTime(x.created_at)}</span> },
          ]} />
      </Card>
    </>
  );
}
