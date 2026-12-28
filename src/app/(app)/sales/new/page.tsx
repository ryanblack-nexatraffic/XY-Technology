import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import type { ServiceOption } from "@/components/features/leads";
import { SaleForm, type SalePrefill } from "@/components/features/sale-form";
import { Card, Empty, LinkButton, PageHeader } from "@/components/ui";
import { isUuid, params, type Search } from "@/lib/query";
import { page, read } from "@/lib/session";
import type { Lead, Quote, QuoteLine } from "@/lib/types";

export const metadata: Metadata = { title: "New sale" };

export default async function NewSalePage({ searchParams }: { searchParams: Search }) {
  const s = await page("sales");
  const { get } = await params(searchParams);
  const lead = get("lead"), line = get("line"), service = get("service");
  const services = await read<ServiceOption[]>(s.client.from("services").select("id,code,name,price,tax_rate,active").eq("active", true).order("name"));
  let prefill: SalePrefill = { service_id: services.find((x) => x.id === service)?.id };
  let blocked: { title: string; body: string; href: string; label: string } | null = null;
  if (line) {
    if (!isUuid(line)) notFound();
    const l = await read<(QuoteLine & { quote_id: string }) | null>(s.client.from("quote_lines").select("*").eq("id", line).maybeSingle());
    if (!l) notFound();
    if (l.sale_id) redirect(`/sales/${l.sale_id}`);
    const q = await read<Quote>(s.client.from("quote_list").select("*").eq("id", l.quote_id).single());
    if (q.status !== "Accepted") blocked = { title: "The customer has not accepted this quotation yet", body: "Mark it as accepted first, then create the sale.", href: `/quotations/${q.id}`, label: "Open quotation" };
    prefill = { quote_line_id: l.id, customer_name: q.customer_name, customer_phone: q.phone, customer_email: q.email, note: `From quotation ${q.code}. The quoted price is honoured, even if the catalogue has changed.`,
      locked: { code: l.service_code, name: l.service_name, price: l.unit_price, rate: l.tax_rate, qty: l.qty, discount: l.discount } };
  } else if (lead) {
    if (!isUuid(lead)) notFound();
    const l = await read<Lead | null>(s.client.from("lead_list").select("*").eq("id", lead).maybeSingle());
    if (!l) notFound();
    if (l.stage !== "Won") blocked = { title: "This lead is not won yet", body: "Move it to Won first, then create the sale.", href: `/leads/${l.id}`, label: "Open lead" };
    prefill = { lead_id: l.id, customer_name: l.name, customer_phone: l.phone, service_id: services.find((x) => x.id === l.service_id)?.id, note: `From lead ${l.code}.` };
  }
  return (
    <>
      <PageHeader title="New Sale" description="Creating the sale sends the work to operations." />
      {blocked ? <Card flush><Empty title={blocked.title} action={<LinkButton href={blocked.href} variant="primary">{blocked.label}</LinkButton>}>{blocked.body}</Empty></Card>
        : !services.length && !prefill.locked ? <Card flush><Empty title="No services to sell yet">Ask your Admin to add services to the catalogue.</Empty></Card>
          : <SaleForm key={line || lead || service || "new"} services={services} prefill={prefill} />}
    </>
  );
}
