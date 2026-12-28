import type { Metadata } from "next";
import { DataTable } from "@/components/data-table";
import { Filters } from "@/components/filters";
import { Card, Empty, LinkButton, PageHeader, TextLink } from "@/components/ui";
import { matchAny, params, sorting, type Search } from "@/lib/query";
import { page, read, readPage } from "@/lib/session";
import type { Customer } from "@/lib/types";

export const metadata: Metadata = { title: "Customers" };

export default async function CustomersPage({ searchParams }: { searchParams: Search }) {
  const s = await page("admin", "sales");
  const { get, getId, page: pageNo, from, to } = await params(searchParams);
  const admin = s.user.role === "admin";
  const query = { q: get("q"), owner: getId("owner"), show: get("show"), sort: get("sort") };
  let q = s.client.from("customer_list").select("*", { count: "exact" });
  if (query.q) q = q.or(matchAny(["code", "name", "phone", "email"], query.q));
  if (admin && query.owner) q = q.eq("owner_id", query.owner);
  if (query.show === "pending") q = q.gt("pending", 0);
  if (query.show === "nosale") q = q.eq("sale_count", 0);
  const order = sorting(query.sort, ["name", "sale_count", "billed", "pending", "last_sale_on", "created_at"], "-created_at");
  const [rows, waiting] = await Promise.all([
    readPage<Customer>(q.order(order.column, { ascending: order.ascending, nullsFirst: false }).order("id").range(from, to)),
    read<Customer[]>(s.client.from("customer_list").select("*").eq("sale_count", 0).not("lead_id", "is", null).order("created_at", { ascending: false }).limit(6)),
  ]);
  const filtered = query.q || query.owner || query.show;
  return (
    <>
      <PageHeader title={admin ? "Customers 360" : "My Customers"} description="Everything about a customer in one place: sales, payments, documents and notes." />
      {waiting.length > 0 && !filtered && (
        <Card className="mb-5" title="Converted, no sale yet" description="These deals are won. Create the sale to start the work.">
          <ul className="grid gap-x-8 gap-y-3 sm:grid-cols-2">{waiting.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-3"><span className="min-w-0"><TextLink href={`/customers/${c.id}`}>{c.name}</TextLink><span className="block text-xs text-muted">{c.code}{admin && `, ${s.memberName(c.owner_id)}`}</span></span>
              {!admin && c.lead_id && <LinkButton size="sm" href={`/sales/new?lead=${c.lead_id}`}>Create sale</LinkButton>}</li>
          ))}</ul>
        </Card>
      )}
      <Card flush>
        <Filters search="Search customers" choices={[{ name: "show", label: "Show", options: [{ value: "pending", label: "Payment pending" }, { value: "nosale", label: "No sale yet" }] }, ...(admin ? [{ name: "owner", label: "Owner", options: s.members.filter((m) => m.role === "sales").map((m) => ({ value: m.id, label: m.full_name })) }] : [])]} />
        <DataTable rows={rows.rows} caption="Customers" nav={{ path: "/customers", query, sort: query.sort || "-created_at", page: pageNo, total: rows.total }}
          empty={filtered ? <Empty title="No customers match these filters">Try a different search, or clear the filters.</Empty> : <Empty title="No customers yet">Customers appear here when a lead is won or a sale is created.</Empty>}
          columns={[
            { key: "name", header: "Customer", sort: "name", cell: (c) => <span><TextLink href={`/customers/${c.id}`}>{c.name}</TextLink><span className="block text-xs text-muted">{c.code}</span></span> },
            { key: "phone", header: "Phone", cell: (c) => c.phone || <span className="text-muted">None</span> },
            { key: "sales", header: "Sales", sort: "sale_count", align: "right", cell: (c) => c.sale_count },
            { key: "billed", header: "Billed", sort: "billed", align: "right", cell: (c) => s.format.money(c.billed) },
            { key: "pending", header: "Pending", sort: "pending", align: "right", cell: (c) => <span className={c.pending > 0 ? "text-warn" : "text-muted"}>{s.format.money(c.pending)}</span> },
            { key: "last", header: "Last sale", sort: "last_sale_on", cell: (c) => (c.last_sale_on ? s.format.date(c.last_sale_on) : <span className="text-muted">None</span>) },
            ...(admin ? [{ key: "owner", header: "Owner", cell: (c: Customer) => s.memberName(c.owner_id) }] : []),
          ]} />
      </Card>
    </>
  );
}
