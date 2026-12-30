"use client";

import { PencilSimple, Plus, Trash } from "@phosphor-icons/react";
import { useState } from "react";
import { approveExpense, deleteExpense, saveExpense } from "@/actions/admin";
import { round } from "@/lib/calc";
import type { Expense, Uploaded } from "@/lib/types";
import { useApp } from "../app-context";
import { FilePicker } from "../file-picker";
import { ActionButton, DateField, DialogButton, Form, FormButtons, FormError, Input, Select, Textarea, useAction, values } from "../form";

function ExpenseForm({ expense, close }: { expense?: Expense; close: () => void }) {
  const { names, settings, today, format } = useApp();
  const { pending, error, fields, submit } = useAction();
  const [amount, setAmount] = useState(String(expense?.amount ?? "")), [rate, setRate] = useState(String(expense?.tax_rate ?? 0));
  const [receipt, setReceipt] = useState<Uploaded | null>(null);
  const keep = (list: string[], current?: string) => (current && !list.includes(current) ? [...list, current] : list);
  const net = Number(amount) || 0, tax = round((net * (Number(rate) || 0)) / 100, settings.money_decimals ?? 2);
  return (
    <Form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { const v = values(e); submit(() => saveExpense({ ...v, id: expense?.id, receipt }), { message: expense ? "Expense updated" : "Expense added", quiet: true, then: close }); }}>
      <Input label="Vendor" name="vendor" defaultValue={expense?.vendor} required maxLength={160} error={fields.vendor} autoFocus />
      <DateField label="Date" name="spent_on" max={today} defaultValue={expense?.spent_on ?? today} required error={fields.spent_on} />
      <Select label="Category" name="category" required defaultValue={expense?.category ?? ""} error={fields.category} placeholder="Choose a category" options={keep(names("expense_category"), expense?.category)} />
      <Select label="Payment method" name="payment_method" required defaultValue={expense?.payment_method ?? ""} error={fields.payment_method} placeholder="Choose a method" options={keep(names("payment_method"), expense?.payment_method)} />
      <Input label="Amount before tax" name="amount" type="number" inputMode="decimal" min={0} step="any" required value={amount} onChange={(e) => setAmount(e.target.value)} error={fields.amount} />
      <Input label={`${settings.tax_label ?? "Tax"} rate (%)`} name="tax_rate" type="number" inputMode="decimal" min={0} max={100} step="any" required value={rate} onChange={(e) => setRate(e.target.value)} hint={`Total ${format.money(net + tax)}, including ${format.money(tax)} tax`} error={fields.tax_rate} />
      <Select label="Paid from" name="payment_account" defaultValue={expense?.payment_account ?? ""} optional className="sm:col-span-2" options={[{ value: "", label: "Not set" }, ...keep(names("payment_account"), expense?.payment_account).map((c) => ({ value: c, label: c }))]} />
      <Textarea label="Description" name="description" defaultValue={expense?.description} maxLength={2000} optional className="sm:col-span-2" />
      <div className="sm:col-span-2"><FilePicker label={expense?.documents?.length ? "Add another receipt" : "Receipt"} onChange={setReceipt} /></div>
      <div className="space-y-3 sm:col-span-2"><FormError>{error}</FormError><FormButtons pending={pending} label={expense ? "Save changes" : "Add expense"} onCancel={close} /></div>
    </Form>
  );
}
export function NewExpenseButton() {
  return <DialogButton variant="primary" icon={<Plus size={16} weight="bold" />} label="Add expense" title="Add expense" description="New expenses wait for approval before they count in Profit & Loss.">{(close) => <ExpenseForm close={close} />}</DialogButton>;
}
export function ExpenseActions({ expense }: { expense: Expense }) {
  const { format } = useApp();
  if (expense.status !== "Pending") return null;
  return (
    <span className="flex items-center justify-end gap-1">
      <ActionButton size="sm" ariaLabel={`Approve ${expense.code}`} ask={{ tone: "primary", title: "Approve this expense?", body: "It counts in Profit & Loss straight away and can no longer be edited or deleted.", confirm: "Approve", facts: [["Vendor", expense.vendor], ["Date", format.date(expense.spent_on)], ["Total", format.money(expense.total)]] }} action={() => approveExpense({ id: expense.id })} message={`${expense.code} approved`}>Approve</ActionButton>
      <DialogButton variant="quiet" size="icon" icon={<PencilSimple size={16} />} label="" ariaLabel={`Edit ${expense.code}`} title={`Edit ${expense.code}`}>{(close) => <ExpenseForm expense={expense} close={close} />}</DialogButton>
      {!expense.documents?.length && <ActionButton variant="quiet" size="icon" ariaLabel={`Delete ${expense.code}`} ask={{ title: "Delete this expense?", body: `${expense.code} from ${expense.vendor} will be removed for good.`, confirm: "Delete expense" }} message="Expense deleted" action={() => deleteExpense({ id: expense.id })}><Trash size={16} /></ActionButton>}
    </span>
  );
}
