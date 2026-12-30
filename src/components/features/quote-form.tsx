"use client";

import { Plus, Trash } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { saveQuote } from "@/actions/crm";
import { lineTotals, round } from "@/lib/calc";
import type { Lead, Quote, QuoteLine } from "@/lib/types";
import { useApp } from "../app-context";
import { useConfirm } from "../confirm";
import { Form, FormError, Input, Select, Textarea, useAction } from "../form";
import { Button, Card, Notice } from "../ui";
import type { ServiceOption } from "./leads";
import { Totals } from "./totals";

type Line = { key: number; service_id: string; qty: string; discount: string };

export function QuoteForm({ services, lead, quote, lines: saved, validDays }: { services: ServiceOption[]; lead?: Lead; quote?: Quote; lines?: QuoteLine[]; validDays?: number }) {
  const { user, members, settings, format } = useApp();
  const router = useRouter();
  const { pending, error, fields, submit } = useAction();
  const confirm = useConfirm();
  const next = useRef(100);
  const [lines, setLines] = useState<Line[]>(saved?.map((l, i) => ({ key: i, service_id: l.service_id, qty: String(l.qty), discount: String(l.discount) })) ?? [{ key: 0, service_id: lead?.service_id && services.some((s) => s.id === lead.service_id && s.active) ? lead.service_id : "", qty: "1", discount: "0" }]);
  const send = useRef(false);
  const decimals = settings.money_decimals ?? 2;
  const set = (key: number, change: Partial<Line>) => setLines((all) => all.map((l) => (l.key === key ? { ...l, ...change } : l)));

  const priced = lines.map((l) => {
    // A draft keeps the price it was first quoted at.
    const old = saved?.find((x) => x.service_id === l.service_id), service = services.find((s) => s.id === l.service_id);
    const price = old?.unit_price ?? service?.price ?? 0, rate = old?.tax_rate ?? service?.tax_rate ?? 0, qty = Number(l.qty) || 0, discount = Number(l.discount) || 0;
    return { ...l, price, rate, qtyN: qty, discountN: discount, gross: price * qty, ...lineTotals(price, qty, discount, rate, decimals), over: discount > price * qty };
  });
  const sum = (pick: (l: (typeof priced)[number]) => number) => round(priced.reduce((a, l) => a + pick(l), 0), 4);
  const rates = new Set(priced.filter((l) => l.service_id).map((l) => l.rate));

  return (
    <Form className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]" onSubmit={async (e) => {
      const v = Object.fromEntries(new FormData(e.currentTarget));
      const sending = send.current; send.current = false;
      if (sending && !(await confirm({ tone: "primary", title: "Save and mark as sent?", body: "After this the quotation can no longer be edited or deleted. The app does not send it for you.", confirm: "Mark sent", facts: [["Customer", String(v.customer_name)], ["Grand total", format.money(sum((l) => l.total))]] }))) return;
      submit(() => saveQuote({ ...v, id: quote?.id, lead_id: lead?.id ?? quote?.lead_id, lines: lines.map(({ service_id, qty, discount }) => ({ service_id, qty, discount: discount || 0 })), send: sending }),
        { quiet: true, then: (r) => { toast.success(sending ? "Quotation saved and marked as sent" : "Draft saved"); router.push(`/quotations/${r.id}`); } });
    }}>
      <div className="space-y-5">
        <Card title="Customer">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Customer name" name="customer_name" defaultValue={quote?.customer_name ?? lead?.name} required maxLength={160} error={fields.customer_name} className="sm:col-span-2" />
            <Input label="Phone" name="phone" type="tel" defaultValue={quote?.phone ?? lead?.phone} optional error={fields.phone} />
            <Input label="Email" name="email" type="email" defaultValue={quote?.email} optional error={fields.email} />
            {user.role === "admin" && !lead && !quote && (
              <Select label="Sales member" name="owner_id" defaultValue="" required error={fields.owner_id} hint="They will follow up and create the sale." className="sm:col-span-2" placeholder="Choose who owns this quotation" options={members.filter((m) => m.role === "sales" && m.active).map((m) => ({ value: m.id, label: m.full_name }))} />
            )}
          </div>
        </Card>
        <Card title="Services" description="Prices and tax come from your catalogue and are locked to this quotation.">
          <div className="space-y-5">
            {priced.map((l, i) => (
              <fieldset key={l.key} className="grid grid-cols-2 gap-3 border-t border-line pt-4 first:border-0 first:pt-0 sm:grid-cols-[minmax(0,1fr)_88px_120px_44px]">
                <legend className="sr-only">Line {i + 1}</legend>
                <Select label="Service" required value={l.service_id} onValue={(service_id) => set(l.key, { service_id })} placeholder="Choose a service" options={services.filter((s) => s.active || saved?.some((x) => x.service_id === s.id)).map((s) => ({ value: s.id, label: s.name, detail: `${s.code}, ${format.money(s.price)}` }))} className="col-span-2 sm:col-span-1" hint={l.service_id ? `${format.money(l.price)} each, tax ${l.rate}%. Line total ${format.money(l.total)}` : undefined} />
                <Input label="Quantity" type="number" inputMode="numeric" min={1} max={100000} step={1} required value={l.qty} onChange={(e) => set(l.key, { qty: e.target.value })} />
                <Input label="Discount" type="number" inputMode="decimal" min={0} step="any" value={l.discount} onChange={(e) => set(l.key, { discount: e.target.value })} error={l.over ? "More than the price" : undefined} />
                {lines.length > 1 && <Button variant="quiet" size="icon" aria-label={`Remove line ${i + 1}`} className="col-span-2 justify-self-end sm:col-span-1 sm:mt-[26px]" onClick={() => setLines((all) => all.filter((x) => x.key !== l.key))}><Trash size={16} /></Button>}
              </fieldset>
            ))}
            <Button size="sm" disabled={lines.length >= 50} onClick={() => setLines((all) => [...all, { key: next.current++, service_id: "", qty: "1", discount: "0" }])}><Plus size={14} />Add another service</Button>
          </div>
        </Card>
        <Card title="Terms">
          <div className="space-y-4"><Input label="Valid for (days)" name="valid_days" type="number" min={1} max={365} step={1} defaultValue={validDays ?? 15} required error={fields.valid_days} className="max-w-40" />
            <Textarea label="Notes for the customer" name="notes" defaultValue={quote?.notes} maxLength={4000} optional error={fields.notes} /></div>
        </Card>
      </div>
      <div className="lg:sticky lg:top-20 lg:self-start">
        <Card title="Summary">
          <Totals gross={sum((l) => l.gross)} discount={sum((l) => l.discountN)} taxable={sum((l) => l.taxable)} tax={sum((l) => l.tax)} rate={rates.size === 1 ? [...rates][0] : null} total={sum((l) => l.total)} />
          <div className="mt-5 space-y-2">
            <FormError>{error}</FormError>
            {!services.some((s) => s.active) && <Notice tone="warn">There are no active services yet. An Admin can add them under Services & Products.</Notice>}
            <Button type="submit" variant="primary" className="w-full" disabled={pending || priced.some((l) => l.over)} onClick={() => { send.current = true; }}>{pending ? "Saving..." : "Save and mark sent"}</Button>
            <Button type="submit" className="w-full" disabled={pending || priced.some((l) => l.over)} onClick={() => { send.current = false; }}>Save draft</Button>
          </div>
        </Card>
      </div>
    </Form>
  );
}
