"use client";

import { Plus } from "@phosphor-icons/react";
import { useState } from "react";
import { recordPayment, submitCorrection } from "@/actions/sales";
import type { Uploaded } from "@/lib/types";
import { useApp } from "../app-context";
import { FilePicker } from "../file-picker";
import { DialogButton, FormButtons, FormError, Input, Select, useAction, values } from "../form";
import { Button } from "../ui";

function PaymentForm({ sale, close }: { sale: { id: string; amount_pending: number }; close: () => void }) {
  const { names, format } = useApp();
  const { pending, error, fields, submit } = useAction();
  const [requestId] = useState(() => crypto.randomUUID());
  return (
    <form className="space-y-4" onSubmit={(e) => { const v = values(e); submit(() => recordPayment({ ...v, sale_id: sale.id, request_id: requestId }), { message: "Payment recorded", quiet: true, then: close }); }}>
      <Input label="Amount received" name="amount" type="number" inputMode="decimal" min={0} max={sale.amount_pending} step="any" defaultValue={sale.amount_pending} required hint={`${format.money(sale.amount_pending)} is still pending.`} error={fields.amount} autoFocus />
      <Select label="Payment method" name="method" required defaultValue="" error={fields.method}><option value="" disabled>Choose a method</option>{names("payment_method").map((m) => <option key={m}>{m}</option>)}</Select>
      <Select label="Paid into" name="account" defaultValue="" optional><option value="">Not set</option>{names("payment_account").map((m) => <option key={m}>{m}</option>)}</Select>
      <FormError>{error}</FormError><FormButtons pending={pending} label="Record payment" onCancel={close} />
    </form>
  );
}
export function PaymentButton({ sale }: { sale: { id: string; amount_pending: number } }) {
  return <DialogButton size="sm" icon={<Plus size={14} />} label="Record payment" title="Record payment">{(close) => <PaymentForm sale={sale} close={close} />}</DialogButton>;
}

export function CorrectionForm({ jobId }: { jobId: string }) {
  const [file, setFile] = useState<Uploaded | null>(null);
  const { pending, error, submit } = useAction();
  return (
    <div className="space-y-3">
      <FilePicker label="Replacement document" required onChange={setFile} />
      <FormError>{error}</FormError>
      <Button variant="primary" disabled={!file || pending} onClick={() => submit(() => submitCorrection({ id: jobId, documents: file ? [file] : [] }), { message: "Sent back to operations for review", quiet: true })}>{pending ? "Sending..." : "Send to operations"}</Button>
    </div>
  );
}
