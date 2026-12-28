import type { Metadata } from "next";
import { ContactButtons } from "@/components/features/contact";
import { DocumentList } from "@/components/features/documents";
import { CorrectionForm, PaymentButton } from "@/components/features/sale-actions";
import { Card, Details, LinkButton, Meter, PageHeader, StageBadge, Status, TextLink, Timeline } from "@/components/ui";
import { loadSale } from "@/lib/sales";
import { page, read } from "@/lib/session";
import type { Doc, Payment } from "@/lib/types";

export const metadata: Metadata = { title: "Sale" };

export default async function SalePage({ params }: { params: Promise<{ id: string }> }) {
  const s = await page("admin", "sales");
  const x = await loadSale(s, (await params).id);
  const [payments, docs, remarks, job, quote] = await Promise.all([
    read<Payment[]>(s.client.from("payments").select("*").eq("sale_id", x.id).order("created_at")),
    read<Doc[]>(s.client.from("documents").select("*").eq("sale_id", x.id).order("created_at")),
    read<{ id: string; body: string; author_name: string; created_at: string }[]>(s.client.from("job_remarks").select("*").eq("job_id", x.job_id).order("created_at", { ascending: false }).limit(20)),
    read<{ assigned_to: string | null; due_on: string | null }>(s.client.from("jobs").select("assigned_to,due_on").eq("id", x.job_id).single()),
    x.quote_id ? read<{ id: string; code: string } | null>(s.client.from("quotes").select("id,code").eq("id", x.quote_id).maybeSingle()) : null,
  ]);
  const f = s.format, admin = s.user.role === "admin", customerDocs = docs.filter((d) => d.origin !== "operations"), opsDocs = docs.filter((d) => d.origin === "operations");
  return (
    <>
      <PageHeader back={{ href: "/sales", label: "sales" }} title={<span className="flex flex-wrap items-center gap-3">{x.code}<Status value={x.payment_status} /></span>} description={`${x.service_name} for ${x.customer_name}`}>
        {admin && <LinkButton href={`/operations/${x.job_id}`}>Open job</LinkButton>}
        <LinkButton href={`/sales/${x.id}/invoice`} variant="primary">Invoice</LinkButton>
      </PageHeader>
      {!admin && x.stage_kind === "correction" && (
        <Card className="mb-5 !border-bad/40" title="Operations needs a correction" description={remarks[0]?.body}><CorrectionForm jobId={x.job_id} /></Card>
      )}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-5">
          <Card title="Sale details">
            <Details columns={3} items={[["Service", `${x.service_code}: ${x.service_name}`], ["Price", f.money(x.unit_price)], ["Quantity", x.qty], ["Date", f.date(x.sold_on)], ["Sales member", s.memberName(x.owner_id)],
              ["Source", quote ? <TextLink key="q" href={`/quotations/${quote.id}`}>{quote.code}</TextLink> : x.lead_id ? <TextLink key="l" href={`/leads/${x.lead_id}`}>View lead</TextLink> : "Direct sale"]]} />
            {x.notes && <p className="mt-5 whitespace-pre-wrap border-t border-line pt-4">{x.notes}</p>}
          </Card>
          <Card title="Payments" action={x.amount_pending > 0 && <PaymentButton key={x.amount_pending} sale={{ id: x.id, amount_pending: x.amount_pending }} />}>
            {payments.length ? <ul className="space-y-3">{payments.map((p) => <li key={p.id} className="flex items-start justify-between gap-4"><span>{p.method}{p.account && `, ${p.account}`}<span className="block text-xs text-muted">{f.date(p.paid_on)}, recorded by {p.recorded_name}</span></span><span className="tabular-nums">{f.money(p.amount)}</span></li>)}</ul> : <p className="text-muted">No payment received yet.</p>}
          </Card>
          <Card title="Customer documents"><DocumentList documents={customerDocs} empty="No documents were attached." /></Card>
          <Card title="Documents from operations"><DocumentList documents={opsDocs} empty="Finished work and receipts from operations appear here." /></Card>
        </div>
        <div className="space-y-5">
          <Card title="Amount"><dl className="space-y-2 text-[13px]">
            {x.discount > 0 && <div className="flex justify-between"><dt className="text-muted">Discount</dt><dd className="tabular-nums">{f.money(x.discount)}</dd></div>}
            <div className="flex justify-between"><dt className="text-muted">Taxable amount</dt><dd className="tabular-nums">{f.money(x.taxable)}</dd></div>
            {x.tax_lines.map((t) => <div key={t.label} className="flex justify-between"><dt className="text-muted">{t.label}{t.rate === null ? "" : ` at ${t.rate}%`}</dt><dd className="tabular-nums">{f.money(t.amount)}</dd></div>)}
            <div className="flex justify-between border-t border-line pt-2 text-base font-semibold"><dt>Grand total</dt><dd className="tabular-nums">{f.money(x.grand_total)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Paid</dt><dd className="tabular-nums">{f.money(x.amount_paid)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Pending</dt><dd className={x.amount_pending > 0 ? "font-medium tabular-nums text-warn" : "tabular-nums"}>{f.money(x.amount_pending)}</dd></div>
          </dl></Card>
          <Card title="Work status">
            <StageBadge name={x.stage} kind={x.stage_kind} overdue={x.overdue} />
            <div className="my-4"><div className="mb-1.5 flex justify-between text-[13px]"><span className="text-muted">Progress</span><span className="tabular-nums">{x.progress}%</span></div><Meter value={x.progress} label="Progress" /></div>
            <Details columns={1} items={[["Assigned to", s.memberName(job.assigned_to)], ["Expected completion", job.due_on ? f.date(job.due_on) : "Set when the job is assigned"]]} />
            {remarks.length > 0 && <div className="mt-5"><h3 className="mb-3 text-[13px] font-medium">Remarks</h3><Timeline items={remarks.map((r) => ({ id: r.id, title: r.body, meta: `${r.author_name}, ${f.dateTime(r.created_at)}` }))} /></div>}
          </Card>
          <Card title="Customer"><TextLink href={`/customers/${x.customer_id}`}>{x.customer_name}</TextLink><p className="mt-1">{x.customer_phone || "No phone number"}</p><p className="mb-4 [overflow-wrap:anywhere]">{x.customer_email || "No email address"}</p><ContactButtons phone={x.customer_phone} email={x.customer_email} countryCode={s.settings.phone_country_code} name={x.customer_name} /></Card>
        </div>
      </div>
    </>
  );
}
