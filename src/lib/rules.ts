export const ALERTS: Record<string, { label: string; detail: string }> = {
  newSale: { label: "New sale submitted", detail: "A sale is waiting for an operations member" },
  newAssignment: { label: "New work assigned", detail: "A job was assigned and has not moved yet" },
  correction: { label: "Correction required", detail: "Operations needs a new document" },
  completed: { label: "Work completed", detail: "A job reached completion" },
  overdue: { label: "Job overdue", detail: "A job is past its expected completion date" },
  missing: { label: "Documents missing", detail: "Checklist items are still marked missing" },
  paymentPending: { label: "Payment pending", detail: "A sale is not fully paid" },
  expensePending: { label: "Expense waiting for approval", detail: "An expense needs your decision" },
  large: { label: "Large expense", detail: "An expense is above the amount set in Settings" },
  target: { label: "Target behind", detail: "A sales member is below half of the monthly target" },
};
export const AUTOMATIONS: { key: string; when: string; then: string; note: string }[] = [
  { key: "assign_leads", when: "A new lead is created", then: "Assign it to a sales member in turn", note: "When off, an Admin's lead goes to the first sales member unless one is chosen." },
  { key: "won_follow_up", when: "A deal is won", then: "Create a follow-up task for its owner", note: "The customer record is always created." },
  { key: "payment_reminder", when: "A payment is still due", then: "Remind the sales member in their notifications", note: "Reminders appear in the app. No email or message is sent." },
  { key: "overdue_notice", when: "A follow-up is overdue", then: "Notify the Admin in their notifications", note: "The sales member always sees their own overdue tasks." },
];

const LISTS: Record<string, string> = { lead_source: "Lead sources", expense_category: "Expense categories", payment_method: "Payment methods", payment_account: "Payment accounts" };

/** The log stores short setting names. This puts them in the words used on screen. */
export function auditText(entry: { record_ref: string; old_value: string; new_value: string }) {
  const [, kind, key] = entry.record_ref.match(/^(Alert|Automation) (\w+)$/) ?? [];
  const name = kind === "Alert" ? ALERTS[key]?.label : AUTOMATIONS.find((a) => a.key === key)?.then;
  if (!name) return { record: LISTS[entry.record_ref] ?? entry.record_ref, before: entry.old_value, after: entry.new_value };
  const onOff = (v: string) => (v === "true" ? "On" : v === "false" ? "Off" : v);
  return { record: `${kind}: ${name}`, before: onOff(entry.old_value), after: onOff(entry.new_value) };
}
