"use client";

import { PencilSimple, Plus, UploadSimple } from "@phosphor-icons/react";
import { useState } from "react";
import { toast } from "sonner";
import { importServices, saveScheme, saveService, setSchemeActive } from "@/actions/admin";
import { parseServices, type ServiceRow } from "@/lib/csv";
import type { Scheme, Service } from "@/lib/types";
import { useApp } from "../app-context";
import { DialogButton, FormButtons, FormError, Input, SavingSwitch, Select, Textarea, useAction, values } from "../form";
import { Button } from "../ui";

function ServiceForm({ service, categories, close }: { service?: Service; categories: string[]; close: () => void }) {
  const { settings } = useApp();
  const { pending, error, fields, submit } = useAction();
  return (
    <form className="grid gap-4 sm:grid-cols-6" onSubmit={(e) => { const v = values(e); submit(() => saveService({ ...v, active: v.active === "on", id: service?.id }), { message: service ? "Service updated" : "Service added", quiet: true, then: close }); }}>
      <Input label="Code" name="code" defaultValue={service?.code} required maxLength={30} error={fields.code} className="sm:col-span-2" autoFocus />
      <Input label="Name" name="name" defaultValue={service?.name} required maxLength={160} error={fields.name} className="sm:col-span-4" />
      <Select label="Type" name="type" defaultValue={service?.type ?? "Service"} className="sm:col-span-2"><option>Service</option><option>Product</option></Select>
      <Input label="Category" name="category" defaultValue={service?.category} list="categories" maxLength={80} optional error={fields.category} className="sm:col-span-4" />
      <datalist id="categories">{categories.map((c) => <option key={c} value={c} />)}</datalist>
      <Input label="Price before tax" name="price" type="number" inputMode="decimal" min={0} step="any" defaultValue={service?.price} required error={fields.price} className="sm:col-span-2" />
      <Input label={`${settings.tax_label ?? "Tax"} rate (%)`} name="tax_rate" type="number" inputMode="decimal" min={0} max={100} step="any" defaultValue={service?.tax_rate ?? settings.default_tax_rate ?? 0} required error={fields.tax_rate} className="sm:col-span-2" />
      <Input label="Expected days" name="expected_days" type="number" min={0} max={1000} step={1} defaultValue={service?.expected_days ?? 5} required error={fields.expected_days} className="sm:col-span-2" />
      <Input label="Tax code" name="tax_code" defaultValue={service?.tax_code} maxLength={20} optional hint="For example a SAC or HSN code." error={fields.tax_code} className="sm:col-span-3" />
      <Textarea label="Description" name="description" defaultValue={service?.description} maxLength={2000} optional className="sm:col-span-6" />
      <label className="flex min-h-11 items-center gap-2.5 sm:col-span-6"><input type="checkbox" name="active" defaultChecked={service?.active ?? true} className="size-4 accent-brand" />Available for new quotations and sales</label>
      <div className="space-y-3 sm:col-span-6"><FormError>{error}</FormError><FormButtons pending={pending} label={service ? "Save changes" : "Add service"} onCancel={close} /></div>
    </form>
  );
}
export function ServiceButton({ service, categories }: { service?: Service; categories: string[] }) {
  return service
    ? <DialogButton size="sm" variant="quiet" icon={<PencilSimple size={15} />} label="Edit" ariaLabel={`Edit ${service.name}`} title={`Edit ${service.code}`} description="Existing quotations and sales keep their price.">{(close) => <ServiceForm service={service} categories={categories} close={close} />}</DialogButton>
    : <DialogButton variant="primary" icon={<Plus size={16} weight="bold" />} label="Add service" title="Add service or product">{(close) => <ServiceForm categories={categories} close={close} />}</DialogButton>;
}

function ImportForm({ close }: { close: () => void }) {
  const { settings, format } = useApp();
  const { pending, error, submit } = useAction();
  const [found, setFound] = useState<{ name: string; rows: ServiceRow[]; errors: string[] } | null>(null);
  return (
    <div className="space-y-4">
      <p className="text-muted">Columns, in this order: <span className="font-mono text-[13px] text-ink">code, name, category, price, gst, sac, expectedDays</span>. A row whose code already exists updates that service.</p>
      <label className="block"><span className="mb-1.5 block text-[13px] font-medium">CSV file</span>
        <input type="file" accept=".csv,text/csv" className="control file:mr-3 file:rounded-control file:border-0 file:bg-sunken file:px-3 file:py-1 file:text-ink" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return setFound(null); if (f.size > 900_000) return setFound({ name: f.name, rows: [], errors: ["This file is too large. Split it into smaller files."] }); setFound({ name: f.name, ...parseServices(await f.text(), settings.default_tax_rate ?? 0) }); }} /></label>
      {found && found.errors.length > 0 && <div className="rounded-control bg-bad-soft px-4 py-3 text-[13px] text-bad"><p className="font-medium">Fix these lines, then choose the file again:</p><ul className="mt-1 max-h-40 list-disc overflow-y-auto pl-4">{found.errors.slice(0, 50).map((x) => <li key={x}>{x}</li>)}</ul></div>}
      {found && !found.errors.length && (found.rows.length ? <div className="rounded-control bg-sunken px-4 py-3 text-[13px]"><p className="font-medium">{found.rows.length} {found.rows.length === 1 ? "service" : "services"} ready to import</p><ul className="mt-1 text-muted">{found.rows.slice(0, 4).map((r) => <li key={r.code}>{r.code}: {r.name}, {format.money(r.price)}</li>)}{found.rows.length > 4 && <li>and {found.rows.length - 4} more</li>}</ul></div> : <p className="text-[13px] text-muted">This file has no rows.</p>)}
      <FormError>{error}</FormError>
      <div className="flex justify-end gap-2"><Button variant="quiet" onClick={close}>Cancel</Button><Button variant="primary" disabled={pending || !found?.rows.length || found.errors.length > 0} onClick={() => submit(() => importServices({ rows: found!.rows }), { quiet: true, then: (r) => { toast.success(`${r.added} added, ${r.updated} updated`); close(); } })}>{pending ? "Importing..." : "Import"}</Button></div>
    </div>
  );
}
export function ImportButton() {
  return <DialogButton icon={<UploadSimple size={16} />} label="Import CSV" title="Import services">{(close) => <ImportForm close={close} />}</DialogButton>;
}

function SchemeForm({ scheme, close }: { scheme?: Scheme; close: () => void }) {
  const { settings } = useApp();
  const { pending, error, fields, submit } = useAction();
  return (
    <form className="grid gap-4 sm:grid-cols-6" onSubmit={(e) => { const v = values(e); submit(() => saveScheme({ ...v, id: scheme?.id }), { message: scheme ? "Scheme updated" : "Scheme added", quiet: true, then: close }); }}>
      <Input label="Code" name="code" defaultValue={scheme?.code} required maxLength={30} error={fields.code} className="sm:col-span-2" autoFocus />
      <Input label="Name" name="name" defaultValue={scheme?.name} required maxLength={160} error={fields.name} className="sm:col-span-4" />
      <Select label="Type" name="type" defaultValue={scheme?.type ?? "Loan"} className="sm:col-span-2">{["Loan", "Subsidy", "Credit Support", "Grant", "Other"].map((t) => <option key={t}>{t}</option>)}</Select>
      <Input label="Service fee" name="fee" type="number" inputMode="decimal" min={0} step="any" defaultValue={scheme?.fee ?? 0} required error={fields.fee} className="sm:col-span-2" />
      <Input label={`${settings.tax_label ?? "Tax"} rate (%)`} name="tax_rate" type="number" inputMode="decimal" min={0} max={100} step="any" defaultValue={scheme?.tax_rate ?? settings.default_tax_rate ?? 0} required error={fields.tax_rate} className="sm:col-span-2" />
      <Textarea label="Description" name="description" defaultValue={scheme?.description} maxLength={2000} optional className="sm:col-span-6" />
      <Textarea label="Who is eligible" name="eligibility" defaultValue={scheme?.eligibility} maxLength={2000} optional className="sm:col-span-3" />
      <Textarea label="Benefit" name="benefit" defaultValue={scheme?.benefit} maxLength={2000} optional className="sm:col-span-3" />
      <Textarea label="Documents needed" name="documents" defaultValue={scheme?.documents} maxLength={2000} optional className="sm:col-span-6" />
      <Input label="Official web page" name="link" type="url" placeholder="https://" defaultValue={scheme?.link} optional error={fields.link} className="sm:col-span-4" />
      <Input label="Last checked on" name="verified_on" type="date" defaultValue={scheme?.verified_on ?? ""} optional error={fields.verified_on} className="sm:col-span-2" />
      <div className="space-y-3 sm:col-span-6"><FormError>{error}</FormError><FormButtons pending={pending} label={scheme ? "Save changes" : "Add scheme"} onCancel={close} /></div>
    </form>
  );
}
export function SchemeButton({ scheme }: { scheme?: Scheme }) {
  return scheme
    ? <DialogButton wide size="sm" icon={<PencilSimple size={15} />} label="Edit" ariaLabel={`Edit ${scheme.name}`} title={`Edit ${scheme.code}`}>{(close) => <SchemeForm scheme={scheme} close={close} />}</DialogButton>
    : <DialogButton wide variant="primary" icon={<Plus size={16} weight="bold" />} label="Add scheme" title="Add government scheme">{(close) => <SchemeForm close={close} />}</DialogButton>;
}
export function SchemeSwitch({ scheme }: { scheme: Pick<Scheme, "id" | "name" | "active"> }) {
  return <SavingSwitch checked={scheme.active} label={scheme.name} action={(active) => setSchemeActive({ id: scheme.id, active })} />;
}
