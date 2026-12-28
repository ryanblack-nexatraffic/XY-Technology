import type { Metadata } from "next";
import { DataTable } from "@/components/data-table";
import { ContactButtons } from "@/components/features/contact";
import { QuoteActions } from "@/components/features/quote-actions";
import { Card, Details, LinkButton, Notice, PageHeader, Status, TextLink } from "@/components/ui";
import { loadQuote } from "@/lib/quotes";
import { page } from "@/lib/session";

export const metadata: Metadata = { title: "Quotation" };

export default async function QuotePage({ params }: { params: Promise<{ id: string }> }) {
  const s = await page("admin", "sales");
  const { quote: q, lines } = await loadQuote(s, (await params).id);
  const f = s.format, sales = s.user.role === "sales", canSell = q.status === "Accepted";
  return (
    <>
      <PageHeader back={{ href: "/quotations", label: "quotations" }} title={<span className="flex flex-wrap items-center gap-3">{q.code}<Status value={q.expired ? "Expired" : q.status} /></span>} description={`For ${q.customer_name}`}>
        <LinkButton href={`/quotations/${q.id}/document`}>Document</LinkButton>
        <QuoteActions quote={{ id: q.id, status: q.status, code: q.code, expired: q.expired }} firstOpenLine={lines.find((l) => !l.sale_id)?.id ?? null} />
      </PageHeader>
      {canSell && !sales && <Notice className="mb-5">{s.memberName(q.owner_id)} can now create the sale from their account.</Notice>}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-5">
          <Card title="Services" flush>
            <DataTable rows={lines} caption="Quoted services" empty={null} columns={[
              { key: "service", header: "Service", cell: (l) => <span>{l.service_name}<span className="block text-xs text-muted">{l.service_code}</span></span> },
              { key: "price", header: "Price", align: "right", cell: (l) => f.money(l.unit_price) },
              { key: "qty", header: "Qty", align: "right", cell: (l) => l.qty },
              { key: "discount", header: "Discount", align: "right", cell: (l) => (l.discount ? f.money(l.discount) : <span className="text-muted">None</span>) },
              { key: "total", header: "Total", align: "right", cell: (l) => f.money(l.taxable + l.tax_total) },
              { key: "sale", header: "", cell: (l) => (l.sale_id ? <LinkButton size="sm" href={`/sales/${l.sale_id}`}>View sale</LinkButton> : canSell && sales ? <LinkButton size="sm" variant="primary" href={`/sales/new?line=${l.id}`}>Create sale</LinkButton> : null) },
            ]} />
          </Card>
          {q.notes && <Card title="Notes"><p className="whitespace-pre-wrap">{q.notes}</p></Card>}
        </div>
        <div className="space-y-5">
          <Card title="Amount"><dl className="space-y-2 text-[13px]"><div className="flex justify-between"><dt className="text-muted">Taxable amount</dt><dd className="tabular-nums">{f.money(q.taxable)}</dd></div>{q.tax_lines.map((t) => <div key={t.label} className="flex justify-between"><dt className="text-muted">{t.label}{t.rate === null ? "" : ` at ${t.rate}%`}</dt><dd className="tabular-nums">{f.money(t.amount)}</dd></div>)}<div className="flex justify-between border-t border-line pt-2 text-base font-semibold"><dt>Grand total</dt><dd className="tabular-nums">{f.money(q.grand_total)}</dd></div></dl></Card>
          <Card title="Details"><Details columns={1} items={[["Issued", f.date(q.issued_on)], ["Valid until", f.date(q.valid_until)], ["Owner", s.memberName(q.owner_id)], ...(q.lead_id ? [["Lead", <TextLink key="l" href={`/leads/${q.lead_id}`}>{q.lead_code}</TextLink>] as [string, React.ReactNode]] : []), ["Phone", q.phone || "None"], ["Email", q.email || "None"]]} />
            <div className="mt-4"><ContactButtons phone={q.phone} email={q.email} countryCode={s.settings.phone_country_code} name={q.customer_name} /></div></Card>
        </div>
      </div>
    </>
  );
}
