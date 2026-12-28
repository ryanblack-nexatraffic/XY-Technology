import type { Metadata } from "next";
import { DataTable, hrefWith } from "@/components/data-table";
import { LeadBoard, NewLeadButton, type BoardColumn, type ServiceOption } from "@/components/features/leads";
import { Filters } from "@/components/filters";
import { Segmented } from "@/components/segmented";
import { Badge, Card, Empty, PageHeader, Stats, Status, TextLink } from "@/components/ui";
import { percent } from "@/lib/calc";
import { matchAny, params, sorting, type Search } from "@/lib/query";
import { page, read, readPage } from "@/lib/session";
import { HOT_SCORE, LEAD_STAGES, type Dashboard, type Lead } from "@/lib/types";

export const metadata: Metadata = { title: "Leads" };
const PER_COLUMN = 40;

export default async function LeadsPage({ searchParams }: { searchParams: Search }) {
  const s = await page("admin", "sales");
  const { get, getId, page: pageNo, from, to } = await params(searchParams);
  const admin = s.user.role === "admin", list = get("view") === "list";
  const query = { view: get("view"), q: get("q"), stage: get("stage"), source: get("source"), owner: getId("owner"), hot: get("hot"), sort: get("sort") };
  const base = () => {
    let q = s.client.from("lead_list").select("*", { count: "exact" });
    if (query.q) q = q.or(matchAny(["code", "name", "phone", "interest"], query.q));
    if (query.source) q = q.eq("source", query.source);
    if (admin && query.owner) q = q.eq("owner_id", query.owner);
    if (query.hot) q = q.gte("score", HOT_SCORE).not("stage", "in", '("Won","Lost")');
    return q;
  };
  const order = sorting(query.sort, ["code", "name", "value", "score", "stage_order", "created_at"], "-created_at");
  const table = () => { let q = base(); if (query.stage) q = q.eq("stage", query.stage); return readPage<Lead>(q.order(order.column, { ascending: order.ascending }).order("id").range(from, to)); };

  const [d, services, rows, columns] = await Promise.all([
    read<Dashboard>(s.client.rpc("dashboard")),
    read<ServiceOption[]>(s.client.from("services").select("id,code,name,price,tax_rate,active").order("name")),
    list ? table() : null,
    list ? null : Promise.all(LEAD_STAGES.map(async (stage): Promise<BoardColumn> => {
      const r = await readPage<Lead>(base().eq("stage", stage).order("score", { ascending: false }).order("created_at", { ascending: false }).limit(PER_COLUMN));
      return { stage, total: r.total, leads: r.rows };
    })),
  ]);
  const { leads } = d;
  const add = <NewLeadButton services={services} />;
  const choices = [
    ...(list ? [{ name: "stage", label: "Stage", options: LEAD_STAGES.map((v) => ({ value: v, label: v })) }] : []),
    { name: "source", label: "Source", options: s.lookups.filter((l) => l.kind === "lead_source").map((l) => ({ value: l.name, label: l.name })) },
    ...(admin ? [{ name: "owner", label: "Owner", options: s.members.filter((m) => m.role === "sales").map((m) => ({ value: m.id, label: m.full_name })) }] : []),
    { name: "hot", label: "Score", options: [{ value: "1", label: "Hot leads" }] },
  ];
  return (
    <>
      <PageHeader title={admin ? "Leads & Pipeline" : "My Leads"} description="Move each lead forward until it is won or lost.">{add}</PageHeader>
      <Stats className="mb-5" items={[
        { label: "Leads", value: leads.total }, { label: "Won", value: leads.won }, { label: "Conversion", value: `${percent(leads.won, leads.total)}%`, note: "Won out of all leads" },
        { label: "Pipeline value", value: s.format.money(leads.pipeline), note: "Open leads" }, { label: "Won value", value: s.format.money(leads.won_value) },
      ]} />
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <Segmented label="View" items={[{ href: hrefWith("/leads", query, { view: "", stage: "" }), label: "Board", active: !list }, { href: hrefWith("/leads", query, { view: "list" }), label: "List", active: list }]} />
      </div>
      {leads.total === 0 ? <Card flush><Empty title="No leads yet" action={add}>Add the first enquiry. The app checks for duplicates and assigns an owner.</Empty></Card> : columns ? (
        <><Card flush className="mb-4"><Filters search="Search leads" choices={choices} keep={["view"]} /></Card><LeadBoard columns={columns} /></>
      ) : (
        <Card flush>
          <Filters search="Search leads" choices={choices} keep={["view"]} />
          <DataTable rows={rows!.rows} caption="Leads" nav={{ path: "/leads", query, sort: query.sort || "-created_at", page: pageNo, total: rows!.total }}
            empty={<Empty title="No leads match these filters">Try a different search, or clear the filters.</Empty>}
            columns={[
              { key: "name", header: "Lead", sort: "name", cell: (l) => <span><TextLink href={`/leads/${l.id}`}>{l.name}</TextLink><span className="block text-xs text-muted">{l.code}</span></span> },
              { key: "phone", header: "Phone", cell: (l) => l.phone || <span className="text-muted">None</span> },
              { key: "interest", header: "Interested in", cell: (l) => l.interest || <span className="text-muted">Not decided</span> },
              { key: "stage", header: "Stage", sort: "stage_order", cell: (l) => <Status value={l.stage} /> },
              { key: "score", header: "Score", sort: "score", align: "right", cell: (l) => <span className="inline-flex items-center gap-2">{l.score >= HOT_SCORE && !["Won", "Lost"].includes(l.stage) && <Badge tone="warn">Hot</Badge>}{l.score}</span> },
              { key: "value", header: "Value", sort: "value", align: "right", cell: (l) => s.format.money(l.value) },
              ...(admin ? [{ key: "owner", header: "Owner", cell: (l: Lead) => s.memberName(l.owner_id) }] : []),
              { key: "created", header: "Added", sort: "created_at", cell: (l) => s.format.date(l.created_at) },
            ]} />
        </Card>
      )}
    </>
  );
}
