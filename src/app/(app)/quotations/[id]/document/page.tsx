import type { Metadata } from "next";
import { Paper } from "@/components/features/paper";
import { PrintButton } from "@/components/features/print";
import { PageHeader } from "@/components/ui";
import { loadQuote } from "@/lib/quotes";
import { page } from "@/lib/session";

type Props = { params: Promise<{ id: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { quote } = await loadQuote(await page("admin", "sales"), (await params).id);
  return { title: { absolute: `Quotation ${quote.code}` } };
}

export default async function QuoteDocumentPage({ params }: Props) {
  const s = await page("admin", "sales");
  const { quote: q, lines } = await loadQuote(s, (await params).id);
  return (
    <>
      <div className="no-print"><PageHeader back={{ href: `/quotations/${q.id}`, label: q.code }} title="Quotation document"><PrintButton record={{ kind: "quotation", id: q.id }} /></PageHeader></div>
      <Paper company={s.company} settings={s.settings} format={s.format} title="Quotation" number={q.code} meta={[["Issued", s.format.date(q.issued_on)], ["Valid until", s.format.date(q.valid_until)]]}
        customer={{ name: q.customer_name, phone: q.phone, email: q.email }} lines={lines.map((l) => ({ id: l.id, code: l.service_code, name: l.service_name, qty: l.qty, price: l.unit_price, discount: l.discount, taxRate: l.tax_rate, taxable: l.taxable }))}
        taxable={q.taxable} taxLines={q.tax_lines} total={q.grand_total} notes={q.notes} footer="Prices are locked at the time of quotation and apply until the validity date. Government scheme benefits are not guaranteed: approval depends on the relevant authority." />
    </>
  );
}
