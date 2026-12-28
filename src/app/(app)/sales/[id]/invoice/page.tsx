import type { Metadata } from "next";
import { Paper } from "@/components/features/paper";
import { PrintButton } from "@/components/features/print";
import { PageHeader } from "@/components/ui";
import { loadSale } from "@/lib/sales";
import { page } from "@/lib/session";

type Props = { params: Promise<{ id: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: { absolute: `Invoice ${(await loadSale(await page("admin", "sales"), (await params).id)).code}` } };
}

export default async function InvoicePage({ params }: Props) {
  const s = await page("admin", "sales");
  const x = await loadSale(s, (await params).id);
  const f = s.format;
  return (
    <>
      <div className="no-print"><PageHeader back={{ href: `/sales/${x.id}`, label: x.code }} title="Invoice"><PrintButton record={{ kind: "invoice", id: x.id }} /></PageHeader></div>
      <Paper company={s.company} settings={s.settings} format={f} title="Invoice" number={x.code} meta={[["Date", f.date(x.sold_on)], ["Payment", x.payment_status]]} customer={{ name: x.customer_name, phone: x.customer_phone, email: x.customer_email }}
        lines={[{ id: x.id, code: x.service_code, name: x.service_name, qty: x.qty, price: x.unit_price, discount: x.discount, taxRate: x.tax_rate, taxable: x.taxable }]} taxable={x.taxable} taxLines={x.tax_lines} total={x.grand_total}
        extra={[["Paid", f.money(x.amount_paid)], ["Balance due", f.money(x.amount_pending)]]} notes={x.notes} footer={`Issued by ${s.company}. Payment method: ${x.payment_method}.`} />
    </>
  );
}
