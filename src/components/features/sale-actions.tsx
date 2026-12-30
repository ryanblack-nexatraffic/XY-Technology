"use client";

import { Plus } from "@phosphor-icons/react";
import { useState } from "react";
import { recordPayment, submitCorrection } from "@/actions/sales";
import type { Uploaded } from "@/lib/types";
import { useApp } from "../app-context";
import { FilePicker } from "../file-picker";
import { useConfirm } from "../confirm";
import { DialogButton, Form, FormButtons, FormError, Input, Select, useAction, values } from "../form";
import { Button } from "../ui";

function PaymentForm({ sale, close }: { sale: { id: string; amount_pending: number }; close: () => void }) {
  const { names, format } = useApp();
  const { pending, error, fields, submit } = useAction();
  const confirm = useConfirm();
  const [requestId] = useState(() => crypto.randomUUID());
  return (
    <Form className="space-y-4" onSubmit={async (e) => {
      const v = values(e), amount = Number(v.amount) || 0;
      if (!(await confirm({ tone: "primary", title: "Record this payment?", body: "A recorded payment cannot be edited or removed.", confirm: "Record payment", facts: [["Amount", format.money(amount)], ["Method", v.method], ["Still pending after this", format.money(Math.max(0, sale.amount_pending - amount))]] }))) return;
      submit(() => recordPayment({ ...v, sale_id: sale.id, request_id: requestId }), { message: "Payment recorded", quiet: true, then: close });
    }}>
      <Input label="Amount received" name="amount" type="number" inputMode="decimal" min={0} max={sale.amount_pending} step="any" defaultValue={sale.amount_pending} required hint={`${format.money(sale.amount_pending)} is still pending.`} error={fields.amount} autoFocus />
      <Select label="Payment method" name="method" required defaultValue="" error={fields.method} placeholder="Choose a method" options={names("payment_method")} />
      <Select label="Paid into" name="account" defaultValue="" optional options={[{ value: "", label: "Not set" }, ...names("payment_account").map((m) => ({ value: m, label: m }))]} />
      <FormError>{error}</FormError><FormButtons pending={pending} label="Record payment" onCancel={close} />
    </Form>
  );
}
export function PaymentButton({ sale }: { sale: { id: string; amount_pending: number } }) {
  return <DialogButton size="sm" icon={<Plus size={14} />} label="Record payment" title="Record payment">{(close) => <PaymentForm sale={sale} close={close} />}</DialogButton>;
}

export function CorrectionForm({ jobId }: { jobId: string }) {
  const [file, setFile] = useState<Uploaded | null>(null);
  const { pending, error, submit } = useAction();
  const confirm = useConfirm();
  return (
    <div className="space-y-3">
      <FilePicker label="Replacement document" required onChange={setFile} />
      <FormError>{error}</FormError>
      <Button variant="primary" disabled={!file || pending} onClick={async () => {
        if (!(await confirm({ tone: "primary", title: "Send this document?", body: `${file!.file_name} is added to the sale for good and the job goes back to operations for review.`, confirm: "Send" }))) return;
        submit(() => submitCorrection({ id: jobId, documents: [file!] }), { message: "Sent back to operations for review", quiet: true });
      }}>{pending ? "Sending..." : "Send to operations"}</Button>
    </div>
  );
}
