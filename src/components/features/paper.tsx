import type { ReactNode } from "react";
import type { Format } from "@/lib/format";
import type { Settings, TaxLine } from "@/lib/types";

export type PaperLine = { id: string; code: string; name: string; qty: number; price: number; discount: number; taxRate: number; taxable: number };

/** The printed layout shared by quotations and invoices. */
export function Paper({ company, settings, format, title, number, meta, customer, lines, taxable, taxLines, total, extra, notes, footer }: {
  company: string; settings: Settings; format: Format; title: string; number: string; meta: [string, string][]; customer: { name: string; phone: string; email: string };
  lines: PaperLine[]; taxable: number; taxLines: TaxLine[]; total: number; extra?: [string, string][]; notes: string; footer: ReactNode;
}) {
  const contact = [settings.contact_phone, settings.contact_email].filter(Boolean).join(", ");
  return (
    <article className="mx-auto max-w-3xl rounded-card border border-line bg-surface p-6 shadow-card sm:p-10 print:max-w-none print:rounded-none print:border-0 print:p-0">
      <header className="flex flex-wrap justify-between gap-6 border-b-2 border-brand pb-6">
        <div className="max-w-sm">
          <p className="text-lg font-semibold tracking-tight">{company}</p>
          {settings.tagline && <p className="text-muted">{settings.tagline}</p>}
          {settings.address && <p className="mt-2 whitespace-pre-line text-[13px] text-muted">{settings.address}</p>}
          {contact && <p className="text-[13px] text-muted">{contact}</p>}
          {settings.tax_id_value && <p className="text-[13px] text-muted">{settings.tax_id_label || "Tax number"}: {settings.tax_id_value}</p>}
        </div>
        <div className="sm:text-right"><h1 className="text-2xl font-semibold tracking-tight">{title}</h1><p className="font-mono text-[13px]">{number}</p>
          <dl className="mt-3 space-y-0.5 text-[13px]">{meta.map(([k, v]) => <div key={k} className="flex gap-2 sm:justify-end"><dt className="text-muted">{k}</dt><dd>{v}</dd></div>)}</dl></div>
      </header>
      <section className="py-6"><h2 className="text-[13px] text-muted">{title === "Invoice" ? "Billed to" : "Prepared for"}</h2><p className="mt-0.5 font-medium">{customer.name}</p>{customer.phone && <p className="text-[13px]">{customer.phone}</p>}{customer.email && <p className="text-[13px]">{customer.email}</p>}</section>
      <table className="rt print:!table print:[&_tbody]:!table-row-group print:[&_td::before]:!hidden print:[&_td]:!table-cell print:[&_thead]:!static print:[&_tr]:!table-row">
        <thead className="bg-sunken"><tr><th>Service</th><th className="num">Qty</th><th className="num">Price</th><th className="num">Discount</th><th className="num">Tax</th><th className="num">Amount</th></tr></thead>
        <tbody>{lines.map((l) => (
          <tr key={l.id}><td data-label="Service"><span>{l.name}<span className="block text-xs text-muted">{l.code}</span></span></td><td data-label="Qty" className="num">{l.qty}</td><td data-label="Price" className="num">{format.money(l.price)}</td>
            <td data-label="Discount" className="num">{l.discount ? format.money(l.discount) : "None"}</td><td data-label="Tax" className="num">{l.taxRate}%</td><td data-label="Amount" className="num">{format.money(l.taxable)}</td></tr>
        ))}</tbody>
      </table>
      <dl className="ml-auto mt-6 w-full max-w-xs space-y-2">
        <div className="flex justify-between text-[13px]"><dt className="text-muted">Taxable amount</dt><dd className="tabular-nums">{format.money(taxable)}</dd></div>
        {taxLines.map((t) => <div key={t.label} className="flex justify-between text-[13px]"><dt className="text-muted">{t.label}{t.rate === null ? "" : ` at ${t.rate}%`}</dt><dd className="tabular-nums">{format.money(t.amount)}</dd></div>)}
        <div className="flex justify-between border-t border-line pt-2 text-base font-semibold"><dt>Grand total</dt><dd className="tabular-nums">{format.money(total)}</dd></div>
        {extra?.map(([k, v]) => <div key={k} className="flex justify-between text-[13px]"><dt className="text-muted">{k}</dt><dd className="tabular-nums">{v}</dd></div>)}
      </dl>
      {notes && <section className="mt-8"><h2 className="text-[13px] text-muted">Notes</h2><p className="mt-1 whitespace-pre-wrap">{notes}</p></section>}
      <footer className="mt-10 border-t border-line pt-4 text-xs leading-relaxed text-muted">{footer}</footer>
    </article>
  );
}
