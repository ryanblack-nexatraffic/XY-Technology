import type { Metadata } from "next";
import { DataTable } from "@/components/data-table";
import { ImportButton, ServiceButton } from "@/components/features/catalogue";
import { Filters } from "@/components/filters";
import { Badge, Card, Empty, PageHeader } from "@/components/ui";
import { matchAny, params, sorting, type Search } from "@/lib/query";
import { page, read, readPage } from "@/lib/session";
import type { Service } from "@/lib/types";

export const metadata: Metadata = { title: "Services & Products" };

export default async function ServicesPage({ searchParams }: { searchParams: Search }) {
  const s = await page("admin");
  const { get, page: pageNo, from, to } = await params(searchParams);
  const query = { q: get("q"), category: get("category"), type: get("type"), status: get("status"), sort: get("sort") };
  let q = s.client.from("services").select("*", { count: "exact" });
  if (query.q) q = q.or(matchAny(["code", "name", "category", "tax_code"], query.q));
  if (query.category) q = q.eq("category", query.category);
  if (query.type) q = q.eq("type", query.type);
  if (query.status) q = q.eq("active", query.status === "Active");
  const order = sorting(query.sort, ["code", "name", "category", "price", "expected_days"], "name");
  const [rows, counts] = await Promise.all([readPage<Service>(q.order(order.column, { ascending: order.ascending }).order("id").range(from, to)), read<{ service_categories: string[] }>(s.client.rpc("catalogue_counts"))]);
  const categories = counts.service_categories, filtered = query.q || query.category || query.type || query.status;
  return (
    <>
      <PageHeader title="Services & Products" description="The price and tax set here are used for every new quotation and sale."><ImportButton /><ServiceButton categories={categories} /></PageHeader>
      <Card flush>
        <Filters search="Search services" choices={[{ name: "category", label: "Category", options: categories.map((c) => ({ value: c, label: c })) }, { name: "type", label: "Type", options: ["Service", "Product"].map((v) => ({ value: v, label: v })) }, { name: "status", label: "Status", options: ["Active", "Inactive"].map((v) => ({ value: v, label: v })) }]} />
        <DataTable rows={rows.rows} caption="Services and products" nav={{ path: "/services", query, sort: query.sort || "name", page: pageNo, total: rows.total }}
          empty={filtered ? <Empty title="No services match these filters">Try a different search, or clear the filters.</Empty> : <Empty title="Your catalogue is empty" action={<ServiceButton categories={categories} />}>Add services one by one, or import them from a CSV file.</Empty>}
          columns={[
            { key: "name", header: "Service", sort: "name", cell: (x) => <span className="font-medium">{x.name}<span className="block text-xs font-normal text-muted">{x.type}</span></span> },
            { key: "code", header: "Code", sort: "code", cell: (x) => <span className="font-mono text-[13px]">{x.code}</span> },
            { key: "category", header: "Category", sort: "category", cell: (x) => x.category },
            { key: "price", header: "Price", sort: "price", align: "right", cell: (x) => s.format.money(x.price) },
            { key: "tax", header: s.settings.tax_label ?? "Tax", align: "right", cell: (x) => `${x.tax_rate}%` },
            { key: "taxcode", header: "Tax code", cell: (x) => x.tax_code || <span className="text-muted">None</span> },
            { key: "days", header: "Expected days", sort: "expected_days", align: "right", cell: (x) => x.expected_days },
            { key: "status", header: "Status", cell: (x) => <Badge tone={x.active ? "good" : "neutral"}>{x.active ? "Active" : "Inactive"}</Badge> },
            { key: "actions", header: "", cell: (x) => <ServiceButton service={x} categories={categories} /> },
          ]} />
      </Card>
    </>
  );
}
