"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { createSale } from "@/actions/sales";
import { lineTotals } from "@/lib/calc";
import type { Uploaded } from "@/lib/types";
import { useApp } from "../app-context";
import { FilePicker } from "../file-picker";
import { useConfirm } from "../confirm";
import { Form, FormError, Input, Select, Textarea, useAction } from "../form";
import { Button, Card, Details, Notice } from "../ui";
import type { ServiceOption } from "./leads";
import { Totals } from "./totals";

export type SalePrefill = {
  lead_id?: string; quote_line_id?: string; service_id?: string; customer_name?: string; customer_phone?: string; customer_email?: string; note?: string;
  locked?: { code: string; name: string; price: number; rate: number; qty: number; discount: number };
};

export function SaleForm({ services, prefill }: { services: ServiceOption[]; prefill: SalePrefill }) {
  const { settings, format, names } = useApp();
  const router = useRouter();
  const confirm = useConfirm();
  const { pending, error, fields, submit, setError } = useAction();
  // Sent with the form, so a repeated click or retry can never create a second sale.
  const [requestId] = useState(() => crypto.randomUUID());
  const [serviceId, setServiceId] = useState(prefill.service_id ?? "");
  const [code, setCode] = useState(services.find((s) => s.id === prefill.service_id)?.code ?? "");
  const [qty, setQty] = useState(String(prefill.locked?.qty ?? 1));
  const [discount, setDiscount] = useState(String(prefill.locked?.discount ?? 0));
  const [paid, setPaid] = useState("0");
  const [docs, setDocs] = useState<Record<string, Uploaded | null>>({});
  const service = services.find((s) => s.id === serviceId);
  const price = prefill.locked?.price ?? service?.price ?? 0, rate = prefill.locked?.rate ?? service?.tax_rate ?? 0;
  const q = Number(qty) || 0, off = Number(discount) || 0, t = lineTotals(price, q, off, rate, settings.money_decimals ?? 2);
  const pending_ = t.total - (Number(paid) || 0);
  const methods = names("payment_method"), accounts = names("payment_account");

  return (
    <Form className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]" onSubmit={async (e) => {
      const v = Object.fromEntries(new FormData(e.currentTarget));
      const missing = settings.sale_documents.filter((d) => !docs[d]);
      if (missing.length) { setError(`Still needed: ${missing.join(", ")}.`); return; }
      setError(null);
      if (!(await confirm({ tone: "primary", title: "Create this sale?", body: "It goes to operations straight away. Prices, tax and customer details on a sale cannot be edited later.", confirm: "Create sale",
        facts: [["Customer", String(v.customer_name)], ["Grand total", format.money(t.total)], ["Paid now", format.money(Number(paid) || 0)], ["Still to pay", format.money(Math.max(0, pending_))]] }))) return;
      submit(() => createSale({ ...v, request_id: requestId, service_id: prefill.quote_line_id ? "" : serviceId, quote_line_id: prefill.quote_line_id, lead_id: prefill.lead_id, qty, discount: discount || 0, amount_paid: paid || 0,
        documents: Object.entries(docs).flatMap(([label, file]) => (file ? [{ label, ...file }] : [])) }),
        { quiet: true, then: (r) => { toast.success(`Sale ${r.code} created and sent to operations`); router.push(`/sales/${r.id}`); } });
    }}>
      <div className="space-y-5">
        {prefill.note && <Notice tone="brand">{prefill.note}</Notice>}
        <Card title="Service">
          {prefill.locked ? <Details columns={3} items={[["Service", `${prefill.locked.code}: ${prefill.locked.name}`], ["Quoted price", format.money(price)], ["Tax", `${rate}%`]]} /> : (
            <div className="grid gap-4 sm:grid-cols-[140px_minmax(0,1fr)]">
              <Input label="Service code" value={code} autoCapitalize="characters" autoComplete="off" onChange={(e) => { setCode(e.target.value); setServiceId(services.find((s) => s.code.toLowerCase() === e.target.value.trim().toLowerCase())?.id ?? ""); }} />
              <Select label="Service" required value={serviceId} error={fields.service_id} placeholder="Choose a service" options={services.map((s) => ({ value: s.id, label: s.name, detail: `${s.code}, ${format.money(s.price)}` }))} onValue={(id) => { setServiceId(id); setCode(services.find((s) => s.id === id)?.code ?? ""); }} hint={service ? `${format.money(price)} each, tax ${rate}%. Set by the catalogue.` : code ? "No service has this code." : undefined} />
            </div>
          )}
          <div className="mt-4 grid grid-cols-2 gap-4 sm:max-w-sm">
            <Input label="Quantity" type="number" inputMode="numeric" min={1} max={100000} step={1} required value={qty} onChange={(e) => setQty(e.target.value)} error={fields.qty} />
            <Input label="Discount" type="number" inputMode="decimal" min={0} step="any" value={discount} onChange={(e) => setDiscount(e.target.value)} error={off > price * q ? "More than the price" : fields.discount} />
          </div>
        </Card>
        <Card title="Customer">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Customer name" name="customer_name" defaultValue={prefill.customer_name} required maxLength={160} error={fields.customer_name} className="sm:col-span-2" />
            <Input label="Phone" name="customer_phone" type="tel" defaultValue={prefill.customer_phone} optional error={fields.customer_phone} />
            <Input label="Email" name="customer_email" type="email" defaultValue={prefill.customer_email} optional error={fields.customer_email} />
          </div>
        </Card>
        {settings.sale_documents.length > 0 && <Card title="Documents" description="Files are private: only you, your Admin and the assigned operations member can open them."><div className="space-y-2.5">{settings.sale_documents.map((d) => <FilePicker key={d} label={d} required onChange={(file) => setDocs((all) => ({ ...all, [d]: file }))} />)}</div></Card>}
        <Card title="Payment">
          <div className="grid gap-4 sm:grid-cols-2">
            <Select label="Payment method" name="payment_method" required defaultValue={methods.length === 1 ? methods[0] : ""} error={fields.payment_method} placeholder="Choose a method" options={methods} />
            <Select label="Paid into" name="payment_account" defaultValue="" optional options={[{ value: "", label: "Not set" }, ...accounts.map((m) => ({ value: m, label: m }))]} />
            <Input label="Amount paid now" type="number" inputMode="decimal" min={0} step="any" value={paid} onChange={(e) => setPaid(e.target.value)} hint="Later payments can be added to the sale." error={pending_ < 0 ? "More than the grand total" : fields.amount_paid} />
            <Textarea label="Notes" name="notes" optional maxLength={4000} className="sm:col-span-2" />
          </div>
        </Card>
      </div>
      <div className="lg:sticky lg:top-20 lg:self-start">
        <Card title="Summary">
          <Totals gross={price * q} discount={off} taxable={t.taxable} tax={t.tax} rate={service || prefill.locked ? rate : null} total={t.total} />
          <div className="mt-3 flex justify-between text-[13px]"><span className="text-muted">Still to pay</span><span className="tabular-nums">{format.money(Math.max(0, pending_))}</span></div>
          <div className="mt-5 space-y-3"><FormError>{error}</FormError><Button type="submit" variant="primary" className="w-full" disabled={pending || off > price * q || pending_ < 0}>{pending ? "Creating sale..." : "Create sale"}</Button></div>
        </Card>
      </div>
    </Form>
  );
}
