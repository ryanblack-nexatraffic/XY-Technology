import { Plus } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import { DataTable } from "@/components/data-table";
import { Filters } from "@/components/filters";
import { Card, Empty, LinkButton, PageHeader, StageBadge, Stats, Status, TextLink } from "@/components/ui";
import { matchAny, params, sorting, type Search } from "@/lib/query";
import { page, read, readPage } from "@/lib/session";
import type { Dashboard, Sale } from "@/lib/types";

export const metadata: Metadata = { title: "Sales" };

export default async function SalesPage({ searchParams }: { searchParams: Search }) {
  const s = await page("admin", "sales");
  const { get, getId, page: pageNo, from, to } = await params(searchParams);
  const admin = s.user.role === "admin";
  const query = { q: get("q"), payment: get("payment"), stage: get("stage"), owner: getId("owner"), sort: get("sort") };
  let q = s.client.from("sale_list").select("*", { count: "exact" });
  if (query.q) q = q.or(matchAny(["code", "customer_name", "customer_phone", "service_name", "service_code"], query.q));
  if (query.payment) q = q.eq("payment_status", query.payment);
  if (query.stage) q = q.eq("stage", query.stage);
  if (admin && query.owner) q = q.eq("owner_id", query.owner);
  const order = sorting(query.sort, ["code", "customer_name", "service_name", "sold_at", "grand_total", "amount_pending"], "-sold_at");
  const [d, rows] = await Promise.all([read<Dashboard>(s.client.rpc("dashboard")), readPage<Sale>(q.order(order.column, { ascending: order.ascending }).order("id").range(from, to))]);
  const f = s.format, k = d.sales, create = admin ? null : <LinkButton variant="primary" href="/sales/new"><Plus size={16} weight="bold" />New sale</LinkButton>;
  return (
    <>
      <PageHeader title={admin ? "Sales" : "My Sales"} description="Every sale, its payment and its progress.">{create}</PageHeader>
      <Stats className="mb-5" items={[{ label: "Sales", value: k.count }, { label: "Total billed", value: f.money(k.total) }, { label: "Received", value: f.money(k.received) }, { label: "Pending", value: f.money(k.pending), tone: k.pending > 0 ? "warn" : undefined, note: k.unpaid ? `${k.unpaid} not fully paid` : undefined }]} />
      <Card flush>
        <Filters search="Search sales" choices={[{ name: "payment", label: "Payment", options: ["Pending", "Partial", "Paid"].map((v) => ({ value: v, label: v })) }, { name: "stage", label: "Work status", options: s.stages.filter((x) => !x.archived).map((x) => ({ value: x.name, label: x.name })) }, ...(admin ? [{ name: "owner", label: "Sales member", options: s.members.filter((m) => m.role === "sales").map((m) => ({ value: m.id, label: m.full_name })) }] : [])]} />
        <DataTable rows={rows.rows} caption="Sales" nav={{ path: "/sales", query, sort: query.sort || "-sold_at", page: pageNo, total: rows.total }}
          empty={k.count ? <Empty title="No sales match these filters">Try a different search, or clear the filters.</Empty> : <Empty title="No sales yet" action={create}>{admin ? "Sales members create sales from their account. They appear here straight away." : "Create your first sale, or convert a won lead."}</Empty>}
          columns={[
            { key: "code", header: "Sale", sort: "code", cell: (x) => <span><TextLink href={`/sales/${x.id}`} className="whitespace-nowrap">{x.code}</TextLink><span className="block text-xs text-muted">{f.date(x.sold_on)}</span></span> },
            { key: "customer", header: "Customer", sort: "customer_name", cell: (x) => x.customer_name },
            { key: "service", header: "Service", sort: "service_name", cell: (x) => x.service_name },
            { key: "total", header: "Total", sort: "grand_total", align: "right", cell: (x) => f.money(x.grand_total) },
            { key: "pending", header: "Pending", sort: "amount_pending", align: "right", cell: (x) => <span className={x.amount_pending > 0 ? "text-warn" : "text-muted"}>{f.money(x.amount_pending)}</span> },
            { key: "payment", header: "Payment", cell: (x) => <Status value={x.payment_status} /> },
            { key: "stage", header: "Work status", cell: (x) => <StageBadge name={x.stage} kind={x.stage_kind} overdue={x.overdue} /> },
            ...(admin ? [{ key: "owner", header: "Sales member", cell: (x: Sale) => s.memberName(x.owner_id) }] : []),
          ]} />
      </Card>
    </>
  );
}
