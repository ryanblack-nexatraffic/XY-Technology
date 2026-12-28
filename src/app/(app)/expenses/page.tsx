import { Paperclip } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import { DataTable } from "@/components/data-table";
import { ExpenseActions, NewExpenseButton } from "@/components/features/expenses";
import { Filters } from "@/components/filters";
import { Card, Empty, PageHeader, Stats, Status } from "@/components/ui";
import { matchAny, params, sorting, type Search } from "@/lib/query";
import { page, read, readPage } from "@/lib/session";
import type { Dashboard, Expense } from "@/lib/types";

export const metadata: Metadata = { title: "Expenses" };

export default async function ExpensesPage({ searchParams }: { searchParams: Search }) {
  const s = await page("admin");
  const { get, page: pageNo, from, to } = await params(searchParams);
  const query = { q: get("q"), status: get("status"), category: get("category"), sort: get("sort") };
  let q = s.client.from("expenses").select("*, documents(id,file_name)", { count: "exact" });
  if (query.q) q = q.or(matchAny(["code", "vendor", "category", "description"], query.q));
  if (query.status) q = q.eq("status", query.status);
  if (query.category) q = q.eq("category", query.category);
  const order = sorting(query.sort, ["code", "spent_on", "vendor", "category", "total"], "-spent_on");
  const [d, rows] = await Promise.all([read<Dashboard>(s.client.rpc("dashboard")), readPage<Expense>(q.order(order.column, { ascending: order.ascending }).order("created_at", { ascending: false }).order("id").range(from, to))]);
  const f = s.format, e = d.expenses, filtered = query.q || query.status || query.category;
  return (
    <>
      <PageHeader title="Expenses" description="Only approved expenses count in Profit & Loss."><NewExpenseButton /></PageHeader>
      <Stats className="mb-5" items={[{ label: "Approved", value: f.money(e.approved) }, { label: "Waiting for approval", value: f.money(e.pending), tone: e.pending_count ? "warn" : undefined, note: `${e.pending_count} ${e.pending_count === 1 ? "expense" : "expenses"}` }]} />
      <Card flush>
        <Filters search="Search expenses" choices={[{ name: "status", label: "Status", options: ["Pending", "Approved"].map((v) => ({ value: v, label: v })) }, { name: "category", label: "Category", options: s.lookups.filter((l) => l.kind === "expense_category").map((l) => ({ value: l.name, label: l.name })) }]} />
        <DataTable rows={rows.rows} caption="Expenses" nav={{ path: "/expenses", query, sort: query.sort || "-spent_on", page: pageNo, total: rows.total }}
          empty={filtered ? <Empty title="No expenses match these filters">Try a different search, or clear the filters.</Empty> : <Empty title="No expenses yet" action={<NewExpenseButton />}>Record what the company spends, with a receipt.</Empty>}
          columns={[
            { key: "vendor", header: "Vendor", sort: "vendor", cell: (x) => <span className="font-medium">{x.vendor}<span className="block text-xs font-normal text-muted">{x.code}</span></span> },
            { key: "date", header: "Date", sort: "spent_on", cell: (x) => f.date(x.spent_on) },
            { key: "category", header: "Category", sort: "category", cell: (x) => x.category },
            { key: "tax", header: "Tax", align: "right", cell: (x) => f.money(x.tax_total) },
            { key: "total", header: "Total", sort: "total", align: "right", cell: (x) => f.money(x.total) },
            { key: "receipt", header: "Receipt", cell: (x) => (x.documents?.length ? <span className="flex flex-col gap-1">{x.documents.map((r) => <a key={r.id} href={`/api/documents/${r.id}?view=1`} target="_blank" rel="noopener" className="inline-flex max-w-40 items-center gap-1 text-[13px] text-brand-ink underline-offset-4 hover:underline"><Paperclip size={14} className="shrink-0" /><span className="truncate">{r.file_name}</span></a>)}</span> : <span className="text-muted">None</span>) },
            { key: "status", header: "Status", cell: (x) => <span><Status value={x.status} />{x.approved_by && <span className="mt-1 block text-xs text-muted">{x.approved_by}</span>}</span> },
            { key: "actions", header: "", cell: (x) => (x.status === "Pending" ? <ExpenseActions expense={x} /> : null) },
          ]} />
      </Card>
    </>
  );
}
