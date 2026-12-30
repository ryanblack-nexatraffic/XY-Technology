"use client";

import { PencilSimple } from "@phosphor-icons/react";
import { useRef } from "react";
import { addCustomerNote, updateCustomer } from "@/actions/crm";
import type { Customer } from "@/lib/types";
import { DialogButton, Form, FormButtons, FormError, Input, Textarea, useAction, values } from "../form";
import { Button } from "../ui";

function CustomerForm({ customer, close }: { customer: Customer; close: () => void }) {
  const { pending, error, fields, submit } = useAction();
  return (
    <Form className="space-y-4" onSubmit={(e) => { const v = values(e); submit(() => updateCustomer({ ...v, id: customer.id }), { message: "Customer updated", quiet: true, then: close }); }}>
      <Input label="Name" name="name" defaultValue={customer.name} required maxLength={160} error={fields.name} autoFocus />
      <Input label="Phone" name="phone" type="tel" defaultValue={customer.phone} optional error={fields.phone} />
      <Input label="Email" name="email" type="email" defaultValue={customer.email} optional error={fields.email} />
      <FormError>{error}</FormError><FormButtons pending={pending} label="Save changes" onCancel={close} />
    </Form>
  );
}
export function EditCustomerButton({ customer }: { customer: Customer }) {
  return <DialogButton icon={<PencilSimple size={16} />} label="Edit" title={`Edit ${customer.code}`} description="Past invoices keep the details they were issued with.">{(close) => <CustomerForm customer={customer} close={close} />}</DialogButton>;
}
export function NoteForm({ id }: { id: string }) {
  const { pending, error, submit } = useAction();
  const form = useRef<HTMLFormElement>(null);
  return (
    <Form ref={form} className="space-y-3" onSubmit={(e) => { const v = values(e); submit(() => addCustomerNote({ id, body: v.body }), { message: "Note added", quiet: true, then: () => form.current?.reset() }); }}>
      <Textarea label="Add a note" name="body" required maxLength={2000} rows={3} error={error ?? undefined} />
      <Button type="submit" disabled={pending}>{pending ? "Saving..." : "Save note"}</Button>
    </Form>
  );
}
