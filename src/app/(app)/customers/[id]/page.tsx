import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ContactButtons } from "@/components/features/contact";
import { EditCustomerButton, NoteForm } from "@/components/features/customers";
import { DocumentList } from "@/components/features/documents";
import { Card, Empty, LinkButton, PageHeader, StageBadge, Stats, Status, TextLink, Timeline } from "@/components/ui";
import { isUuid } from "@/lib/query";
import { page, read } from "@/lib/session";
import type { Customer, Doc, Payment, Quote, Sale } from "@/lib/types";

export const metadata: Metadata = { title: "Customer" };
type Note = { id: string; body: string; author_name: string; created_at: string };

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const s = await page("admin", "sales");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const c = await read<Customer | null>(s.client.from("customer_list").select("*").eq("id", id).maybeSingle());
  if (!c) notFound();
  const [sales, notes, quotes] = await Promise.all([
    read<Sale[]>(s.client.from("sale_list").select("*").eq("customer_id", id).order("sold_at", { ascending: false })),
    read<Note[]>(s.client.from("customer_notes").select("*").eq("customer_id", id).order("created_at", { ascending: false }).limit(100)),
    c.lead_id ? read<(Quote & { created_at: string })[]>(s.client.from("quote_list").select("*").eq("lead_id", c.lead_id).order("created_at", { ascending: false })) : [],
  ]);
  const ids = sales.map((x) => x.id);
  const [payments, docs] = ids.length ? await Promise.all([
    read<(Payment & { created_at: string })[]>(s.client.from("payments").select("*").in("sale_id", ids)),
    read<Doc[]>(s.client.from("documents").select("*").in("sale_id", ids).order("created_at", { ascending: false })),
  ]) : [[], []];
  const f = s.format, admin = s.user.role === "admin";
  const events = [
    { id: "start", at: c.created_at, title: "Customer record created" },
    ...sales.map((x) => ({ id: `s${x.id}`, at: x.sold_at, title: `Sale ${x.code}: ${x.service_name}, ${f.money(x.grand_total)}` })),
    ...payments.map((p) => ({ id: `p${p.id}`, at: p.created_at, title: `Payment received: ${f.money(p.amount)} by ${p.method}` })),
    ...quotes.map((q) => ({ id: `q${q.id}`, at: q.created_at, title: `Quotation ${q.code}: ${f.money(q.grand_total)}` })),
    ...notes.map((n) => ({ id: `n${n.id}`, at: n.created_at, title: `Note by ${n.author_name}` })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  return (
    <>
      <PageHeader back={{ href: "/customers", label: "customers" }} title={c.name} description={`${c.code}, looked after by ${s.memberName(c.owner_id)}`}>
        <EditCustomerButton customer={c} />
        {!admin && sales.length === 0 && c.lead_id && <LinkButton variant="primary" href={`/sales/new?lead=${c.lead_id}`}>Create sale</LinkButton>}
      </PageHeader>
      <Stats className="mb-5" items={[{ label: "Sales", value: c.sale_count }, { label: "Billed", value: f.money(c.billed) }, { label: "Pending", value: f.money(c.pending), tone: c.pending > 0 ? "warn" : undefined }, { label: "Last sale", value: c.last_sale_on ? f.date(c.last_sale_on) : "None" }]} />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-5">
          <Card title="Sales" flush>
            {sales.length ? <ul className="pb-2">{sales.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-3">
                <span className="min-w-0"><TextLink href={`/sales/${x.id}`} className="whitespace-nowrap">{x.code}</TextLink><span className="block text-[13px] text-muted">{x.service_name}, {f.date(x.sold_on)}</span></span>
                <span className="flex flex-wrap items-center gap-2"><span className="tabular-nums">{f.money(x.grand_total)}</span><Status value={x.payment_status} />{x.stage && <StageBadge name={x.stage} kind={x.stage_kind} overdue={x.overdue} />}</span>
              </li>))}</ul> : <Empty title="No sales yet" />}
          </Card>
          <Card title="Documents"><DocumentList documents={docs} empty="Documents from this customer's sales appear here." /></Card>
          <Card title="Notes">
            <NoteForm id={c.id} />
            {notes.length > 0 && <ul className="mt-6 space-y-4">{notes.map((n) => <li key={n.id}><p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{n.body}</p><p className="mt-1 text-xs text-muted">{n.author_name}, {f.dateTime(n.created_at)}</p></li>)}</ul>}
          </Card>
        </div>
        <div className="space-y-5">
          <Card title="Contact"><p>{c.phone || "No phone number"}</p><p className="mb-4 mt-1 [overflow-wrap:anywhere]">{c.email || "No email address"}</p><ContactButtons phone={c.phone} email={c.email} countryCode={s.settings.phone_country_code} name={c.name} /></Card>
          <Card title="Timeline"><Timeline items={events.slice(0, 40).map((e) => ({ id: e.id, title: e.title, meta: f.dateTime(e.at) }))} /></Card>
        </div>
      </div>
    </>
  );
}
