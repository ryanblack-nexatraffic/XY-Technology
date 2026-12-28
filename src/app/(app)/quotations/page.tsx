import { Plus } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import { DataTable } from "@/components/data-table";
import { Filters } from "@/components/filters";
import { Card, Empty, LinkButton, PageHeader, Stats, Status, TextLink } from "@/components/ui";
import { matchAny, params, sorting, type Search } from "@/lib/query";
import { page, read, readPage } from "@/lib/session";
import type { Dashboard, Quote } from "@/lib/types";

export const metadata: Metadata = { title: "Quotations" };

export default async function QuotesPage({ searchParams }: { searchParams: Search }) {
  const s = await page("admin", "sales");
  const { get, getId, page: pageNo, from, to } = await params(searchParams);
  const admin = s.user.role === "admin";
  const query = { q: get("q"), status: get("status"), owner: getId("owner"), sort: get("sort") };
  let q = s.client.from("quote_list").select("*", { count: "exact" });
  if (query.q) q = q.or(matchAny(["code", "customer_name", "phone", "lead_code"], query.q));
  if (query.status === "Expired") q = q.eq("expired", true); else if (query.status) q = q.eq("status", query.status);
  if (admin && query.owner) q = q.eq("owner_id", query.owner);
  const order = sorting(query.sort, ["code", "customer_name", "issued_on", "valid_until", "grand_total", "status"], "-code");
  const [d, rows] = await Promise.all([read<Dashboard>(s.client.rpc("dashboard")), readPage<Quote>(q.order(order.column, { ascending: order.ascending }).order("id").range(from, to))]);
  const k = d.quotes, create = <LinkButton variant="primary" href="/quotations/new"><Plus size={16} weight="bold" />New quotation</LinkButton>;
  return (
    <>
      <PageHeader title="Quotations" description="Prices are locked when a quotation is created.">{create}</PageHeader>
      <Stats className="mb-5" items={[{ label: "Quotations", value: k.total }, { label: "Awaiting response", value: k.sent }, { label: "Accepted or converted", value: k.won }, { label: "Open value", value: s.format.money(k.open_value), note: "Drafts and sent" }]} />
      <Card flush>
        <Filters search="Search quotations" choices={[{ name: "status", label: "Status", options: ["Draft", "Sent", "Accepted", "Converted", "Rejected", "Expired"].map((v) => ({ value: v, label: v })) }, ...(admin ? [{ name: "owner", label: "Owner", options: s.members.filter((m) => m.role === "sales").map((m) => ({ value: m.id, label: m.full_name })) }] : [])]} />
        <DataTable rows={rows.rows} caption="Quotations" nav={{ path: "/quotations", query, sort: query.sort || "-code", page: pageNo, total: rows.total }}
          empty={k.total ? <Empty title="No quotations match these filters">Try a different search, or clear the filters.</Empty> : <Empty title="No quotations yet" action={create}>Create one from a lead, or start from scratch.</Empty>}
          columns={[
            { key: "code", header: "Quotation", sort: "code", cell: (x) => <TextLink href={`/quotations/${x.id}`} className="whitespace-nowrap">{x.code}</TextLink> },
            { key: "customer", header: "Customer", sort: "customer_name", cell: (x) => <span>{x.customer_name}{x.lead_id && <span className="block text-xs text-muted">{x.lead_code}</span>}</span> },
            { key: "lines", header: "Services", align: "right", cell: (x) => x.line_count },
            { key: "total", header: "Total", sort: "grand_total", align: "right", cell: (x) => s.format.money(x.grand_total) },
            { key: "status", header: "Status", sort: "status", cell: (x) => <Status value={x.expired ? "Expired" : x.status} /> },
            { key: "issued", header: "Issued", sort: "issued_on", cell: (x) => s.format.date(x.issued_on) },
            { key: "valid", header: "Valid until", sort: "valid_until", cell: (x) => s.format.date(x.valid_until) },
            ...(admin ? [{ key: "owner", header: "Owner", cell: (x: Quote) => s.memberName(x.owner_id) }] : []),
          ]} />
      </Card>
    </>
  );
}
