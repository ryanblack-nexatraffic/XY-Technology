"use client";

import { ArrowDown, ArrowUp, PencilSimple, Plus, Trash } from "@phosphor-icons/react";
import { useState } from "react";
import { moveStage, removeLookup, removeStage, saveDocumentLists, saveLookup, saveSettings, saveStage } from "@/actions/admin";
import type { Lookup, LookupKind, Settings, Stage, TaxComponent } from "@/lib/types";
import { useConfirm } from "../confirm";
import { ActionButton, DialogButton, Form, FormButtons, FormError, Input, Select, Switch, Textarea, useAction, values } from "../form";
import { Badge, Button, Card } from "../ui";

export type CompanyOptions = { currencies: string[]; timezones: string[]; locales: { value: string; label: string }[]; months: string[] };

export function CompanyForm({ settings: s, company, options, setup, then }: { settings: Settings; company: string; options: CompanyOptions; setup?: boolean; then?: () => void }) {
  const { pending, error, fields, submit } = useAction();
  const [parts, setParts] = useState<TaxComponent[]>(s.tax_components);
  const [incl, setIncl] = useState(s.pnl_includes_tax);
  const confirm = useConfirm();
  /** Choices that change figures already on screen, or that cannot be undone later. */
  const important = (v: Record<string, string>): [string, string][] => {
    const month = (n: unknown) => options.months[Number(n) - 1] ?? "Not set", decimals = (n: unknown) => (n === null || n === "" ? "Not set" : Number(n) === 0 ? "Whole units" : `${n} decimals`);
    const all: [string, unknown, unknown, string][] = [
      ["Currency", s.currency_code, v.currency_code, v.currency_code], ["Round amounts to", s.money_decimals, v.money_decimals, decimals(v.money_decimals)], ["Time zone", s.timezone, v.timezone, v.timezone.replace(/_/g, " ")],
      ["Financial year starts in", s.fiscal_year_start_month, v.fiscal_year_start_month, month(v.fiscal_year_start_month)], ["Tax name", s.tax_label, v.tax_label, v.tax_label], ["Default tax rate", s.default_tax_rate, Number(v.default_tax_rate), `${v.default_tax_rate}%`],
      ["Tax in Profit & Loss", s.pnl_includes_tax, incl, incl ? "Included" : "Not included"],
    ];
    return all.filter(([, before, after]) => setup || String(before ?? "") !== String(after ?? "")).map(([label, , , text]) => [label, text]);
  };
  const part = (i: number, change: Partial<TaxComponent>) => setParts((all) => all.map((p, n) => (n === i ? { ...p, ...change } : p)));
  return (
    <Form className="space-y-5" onSubmit={async (e) => {
      const v = values(e), facts = important(v);
      if (facts.length && !(await confirm(setup
        ? { tone: "primary", title: "Are these correct?", body: "Currency and rounding are fixed once the first quotation, sale or expense exists. The rest can be changed later.", confirm: "Finish setup", facts }
        : { tone: "primary", title: "Save these changes?", body: "They apply to everyone in the company straight away.", confirm: "Save changes", facts }))) return;
      submit(() => saveSettings({ ...v, tax_components: parts, pnl_includes_tax: incl }), { message: setup ? "Your company is ready" : "Settings saved", quiet: true, then });
    }}>
      <Card title="Company" description="Shown on quotations and invoices.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Company name" name="company_name" defaultValue={company} required maxLength={120} error={fields.company_name} />
          <Input label="Tagline" name="tagline" defaultValue={s.tagline ?? ""} maxLength={160} optional />
          <Textarea label="Address" name="address" defaultValue={s.address ?? ""} maxLength={400} optional className="sm:col-span-2" />
          <Input label="Contact phone" name="contact_phone" type="tel" defaultValue={s.contact_phone ?? ""} maxLength={30} optional />
          <Input label="Contact email" name="contact_email" type="email" defaultValue={s.contact_email ?? ""} optional error={fields.contact_email} />
        </div>
      </Card>
      <Card title="Money and dates" description="Currency and rounding are fixed once the first quotation, sale or expense exists.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label="Currency" name="currency_code" required defaultValue={s.currency_code ?? ""} error={fields.currency_code} placeholder="Choose a currency" options={options.currencies.map((c) => ({ value: c.slice(0, 3), label: c }))} />
          <Select label="Number format" name="number_locale" required defaultValue={setup ? "" : s.number_locale} error={fields.number_locale} placeholder="Choose a format" options={options.locales} />
          <Select label="Round amounts to" name="money_decimals" required defaultValue={String(s.money_decimals ?? "")} error={fields.money_decimals} placeholder="Choose rounding" options={[{ value: "0", label: "Whole units (no decimals)" }, { value: "2", label: "2 decimals" }, { value: "3", label: "3 decimals" }]} />
          <Select label="Time zone" name="timezone" required defaultValue={s.timezone ?? ""} error={fields.timezone} placeholder="Choose a time zone" options={options.timezones.map((t) => ({ value: t, label: t.replace(/_/g, " ") }))} />
          <Select label="Financial year starts in" name="fiscal_year_start_month" required defaultValue={String(s.fiscal_year_start_month ?? "")} error={fields.fiscal_year_start_month} placeholder="Choose a month" options={options.months.map((m, i) => ({ value: String(i + 1), label: m }))} />
          <Input label="Phone country code" name="phone_country_code" inputMode="numeric" defaultValue={s.phone_country_code ?? ""} maxLength={5} optional hint="Digits only. Needed for WhatsApp links." error={fields.phone_country_code} />
        </div>
      </Card>
      <Card title="Tax">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Tax name" name="tax_label" defaultValue={s.tax_label ?? ""} required maxLength={20} hint="The word printed on documents, for example GST, VAT or Sales tax. Not your tax number." error={fields.tax_label} />
          <Input label="Default tax rate (%)" name="default_tax_rate" type="number" inputMode="decimal" min={0} max={100} step="any" defaultValue={s.default_tax_rate ?? ""} required hint="Used for new services. Each service can have its own rate." error={fields.default_tax_rate} />
          <Input label="Tax number name" name="tax_id_label" defaultValue={s.tax_id_label ?? ""} maxLength={40} optional hint="For example GSTIN or VAT number." error={fields.tax_id_label} />
          <Input label="Your tax number" name="tax_id_value" defaultValue={s.tax_id_value ?? ""} maxLength={60} optional />
        </div>
        <fieldset className="mt-5 border-t border-line pt-4">
          <legend className="sr-only">Tax split</legend>
          <p className="text-[13px] font-medium">Split on documents <span className="font-normal text-muted">(optional)</span></p>
          <p className="mb-3 mt-0.5 text-[13px] text-muted">If your documents must show the tax in parts, name each part and its share. Shares must add up to 100%.</p>
          <div className="space-y-3">{parts.map((p, i) => (
            <div key={i} className="flex items-end gap-3"><Input label="Part" value={p.label} maxLength={20} required onChange={(e) => part(i, { label: e.target.value })} className="flex-1" /><Input label="Share (%)" type="number" min={0} max={100} step="any" required value={p.share} onChange={(e) => part(i, { share: Number(e.target.value) })} className="w-28" /><Button variant="quiet" size="icon" aria-label={`Remove part ${i + 1}`} onClick={() => setParts((all) => all.filter((_, n) => n !== i))}><Trash size={16} /></Button></div>
          ))}</div>
          {fields.tax_components && <p className="mt-2 text-xs text-bad">{fields.tax_components}</p>}
          {parts.length < 4 && <Button size="sm" className="mt-3" onClick={() => setParts((all) => [...all, { label: "", share: Math.max(0, 100 - all.reduce((a, p) => a + p.share, 0)) }])}><Plus size={14} />Add part</Button>}
        </fieldset>
        <div className="mt-5 flex items-start justify-between gap-6 border-t border-line pt-4"><div><p className="text-[13px] font-medium">Include tax in Profit & Loss</p><p className="mt-0.5 text-[13px] text-muted">On: revenue and expenses are counted with tax. Off: both are counted before tax.</p></div><Switch checked={incl} onChange={setIncl} label="Include tax in Profit & Loss" /></div>
      </Card>
      {!setup && (
        <Card title="Targets and limits">
          <div className="grid gap-4 sm:grid-cols-3">
            <Input label="Company monthly target" name="company_monthly_target" type="number" min={0} step="any" defaultValue={s.company_monthly_target} required hint="Member targets are set under Members." error={fields.company_monthly_target} />
            <Input label="Large expense above" name="large_expense_threshold" type="number" min={0} step="any" defaultValue={s.large_expense_threshold} required hint="Raises an alert." error={fields.large_expense_threshold} />
            <Input label="High-value lead from" name="high_value_lead_threshold" type="number" min={0} step="any" defaultValue={s.high_value_lead_threshold} required hint="Adds 10 points to the lead score." error={fields.high_value_lead_threshold} />
          </div>
        </Card>
      )}
      <FormError>{error}</FormError>
      <div className="flex justify-end"><Button type="submit" variant="primary" disabled={pending}>{pending ? "Saving..." : setup ? "Finish setup" : "Save settings"}</Button></div>
    </Form>
  );
}

function NameForm({ initial, weight, withWeight, save, close, label }: { initial?: string; weight?: number; withWeight?: boolean; label: string; close: () => void; save: (v: { name: string; weight: string }) => ReturnType<typeof saveLookup> }) {
  const { pending, error, submit } = useAction();
  return (
    <Form className="space-y-4" onSubmit={(e) => { const v = values(e); submit(() => save({ name: v.name, weight: v.weight ?? "10" }), { message: "Saved", quiet: true, then: close }); }}>
      <Input label="Name" name="name" defaultValue={initial} required maxLength={withWeight === undefined ? 40 : 80} autoFocus />
      {withWeight && <Input label="Score weight" name="weight" type="number" min={0} max={100} step={1} defaultValue={weight ?? 10} required hint="Points a lead gets for coming from this source." />}
      <FormError>{error}</FormError><FormButtons pending={pending} label={label} onCancel={close} />
    </Form>
  );
}

export function StageEditor({ stages }: { stages: Stage[] }) {
  return (
    <Card title="Operations stages" description="The steps a job goes through. Stages marked Required drive the workflow: you can rename and move them, but not remove them." action={<DialogButton size="sm" icon={<Plus size={14} />} label="Add stage" title="Add stage">{(close) => <NameForm label="Add stage" close={close} save={(v) => saveStage({ name: v.name })} />}</DialogButton>}>
      <ol className="space-y-1">{stages.map((st, i) => (
        <li key={st.id} className="flex min-h-11 items-center gap-1"><span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{st.name}{!["custom", "submitted"].includes(st.kind) && <span className="ml-2"><Badge>Required</Badge></span>}</span>
          <ActionButton variant="quiet" size="icon" ariaLabel={`Move ${st.name} up`} disabled={i === 0} action={() => moveStage({ id: st.id, up: true })}><ArrowUp size={15} /></ActionButton>
          <ActionButton variant="quiet" size="icon" ariaLabel={`Move ${st.name} down`} disabled={i === stages.length - 1} action={() => moveStage({ id: st.id, up: false })}><ArrowDown size={15} /></ActionButton>
          <DialogButton variant="quiet" size="icon" icon={<PencilSimple size={15} />} label="" ariaLabel={`Rename ${st.name}`} title="Rename stage">{(close) => <NameForm initial={st.name} label="Save" close={close} save={(v) => saveStage({ id: st.id, name: v.name })} />}</DialogButton>
          {["custom", "submitted"].includes(st.kind) && <ActionButton variant="quiet" size="icon" ariaLabel={`Remove ${st.name}`} ask={{ title: `Remove "${st.name}"?`, body: "Jobs already in this stage stay there until they are moved. It can no longer be chosen.", confirm: "Remove stage" }} message="Stage removed" action={() => removeStage({ id: st.id })}><Trash size={15} /></ActionButton>}
          {!["custom", "submitted"].includes(st.kind) && <span aria-hidden className="size-11 shrink-0 sm:size-10" />}
        </li>
      ))}</ol>
    </Card>
  );
}

export function LookupEditor({ kind, title, description, items }: { kind: LookupKind; title: string; description: string; items: Lookup[] }) {
  const weighted = kind === "lead_source";
  return (
    <Card title={title} description={description} action={<DialogButton size="sm" icon={<Plus size={14} />} label="Add" ariaLabel={`Add to ${title}`} title={`Add to ${title.toLowerCase()}`}>{(close) => <NameForm label="Add" withWeight={weighted} close={close} save={(v) => saveLookup({ ...v, kind })} />}</DialogButton>}>
      {items.length ? <ul className="space-y-1">{items.map((l) => (
        <li key={l.id} className="flex min-h-11 items-center gap-1"><span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{l.name}{weighted && <span className="ml-2 text-xs text-muted">{l.weight} points</span>}</span>
          <DialogButton variant="quiet" size="icon" icon={<PencilSimple size={15} />} label="" ariaLabel={`Edit ${l.name}`} title={`Edit ${l.name}`}>{(close) => <NameForm initial={l.name} weight={l.weight} withWeight={weighted} label="Save" close={close} save={(v) => saveLookup({ ...v, id: l.id, kind })} />}</DialogButton>
          <ActionButton variant="quiet" size="icon" ariaLabel={`Remove ${l.name}`} ask={{ title: `Remove "${l.name}"?`, body: "It can no longer be chosen. Existing records keep it.", confirm: "Remove" }} message="Removed" action={() => removeLookup({ id: l.id })}><Trash size={15} /></ActionButton></li>
      ))}</ul> : <p className="text-muted">Nothing on this list yet.</p>}
    </Card>
  );
}

export function DocumentListsForm({ sale, checklist }: { sale: string[]; checklist: string[] }) {
  const { pending, error, submit } = useAction();
  const confirm = useConfirm();
  const lines = (v: string) => v.split("\n").map((x) => x.trim()).filter(Boolean);
  return (
    <Form onSubmit={async (e) => {
      const v = values(e), docs = lines(v.sale), items = lines(v.checklist);
      if (!(await confirm({ tone: "primary", title: "Save the document lists?", body: docs.length ? "From now on a sale cannot be saved without every required document." : "From now on a sale can be saved without any document.", confirm: "Save lists", facts: [["Required with every sale", String(docs.length)], ["Operations checklist", String(items.length)]] }))) return;
      submit(() => saveDocumentLists({ sale_documents: docs, job_checklist: items }), { message: "Document lists saved", quiet: true });
    }}>
      <Card title="Document lists" description="One entry per line. Changes apply to new sales and jobs only.">
        <div className="grid gap-4 sm:grid-cols-2"><Textarea label="Required with every sale" name="sale" rows={7} defaultValue={sale.join("\n")} hint="The sale cannot be saved without these files. Leave empty to require none." /><Textarea label="Operations checklist" name="checklist" rows={7} defaultValue={checklist.join("\n")} hint="Added to each new job for the assigned member to verify." /></div>
        <div className="mt-4 space-y-3"><FormError>{error}</FormError><div className="flex justify-end"><Button type="submit" variant="primary" disabled={pending}>{pending ? "Saving..." : "Save lists"}</Button></div></div>
      </Card>
    </Form>
  );
}
