"use server";

import { z } from "zod";
import { ALL, amount, day, email, id, OFFICE, optionalId, optionalText, phone, run, text } from "@/lib/run";
import { LEAD_STAGES } from "@/lib/types";

const lead = z.object({ name: text("Name", 160), phone, source: text("Source", 80), service_id: optionalId, value: amount("Value").default(0), owner_id: optionalId, force: z.boolean().optional().default(false) });

export type LeadCreated = { id?: string; code?: string; owner?: string; duplicate?: { kind: string; visible: boolean; code?: string; name?: string; owner?: string } };
export async function createLead(input: unknown) {
  return run(OFFICE, lead, input, ({ force, ...p }, { rpc }) => rpc<LeadCreated>("create_lead", { p, p_force: force }));
}
export async function updateLead(input: unknown) {
  return run(OFFICE, lead.extend({ id }), input, ({ id, ...p }, { rpc }) => rpc("update_lead", { p_id: id, p }));
}
export type StageMoved = { won: boolean; lead_id?: string; customer?: string; task?: string | null; owner?: string; mine?: boolean };
export async function changeLeadStage(input: unknown) {
  return run(OFFICE, z.object({ id, stage: z.enum(LEAD_STAGES) }), input, (d, { rpc }) => rpc<StageMoved>("change_lead_stage", { p_id: d.id, p_stage: d.stage }));
}
export async function reassignLead(input: unknown) {
  return run(["admin"], z.object({ id, owner_id: id }), input, (d, { rpc }) => rpc("reassign_lead", { p_id: d.id, p_owner: d.owner_id }));
}

export async function updateCustomer(input: unknown) {
  return run(OFFICE, z.object({ id, name: text("Name", 160), phone, email }), input, (d, { rpc }) => rpc("update_customer", { p_id: d.id, p_name: d.name, p_phone: d.phone, p_email: d.email }));
}
export async function addCustomerNote(input: unknown) {
  return run(OFFICE, z.object({ id, body: text("Note", 2000) }), input, (d, { rpc }) => rpc("add_customer_note", { p_id: d.id, p_body: d.body }));
}

export async function saveTask(input: unknown) {
  return run(OFFICE, z.object({ id: optionalId, title: text("Title", 200), type: z.enum(["Call", "Meeting", "Follow-up"]), due_on: day, assigned_to: optionalId }), input,
    ({ id, ...p }, { rpc }) => rpc("save_task", { p_id: id, p }));
}
export async function setTaskDone(input: unknown) {
  return run(OFFICE, z.object({ id, done: z.boolean() }), input, (d, { rpc }) => rpc("set_task_done", { p_id: d.id, p_done: d.done }));
}
export async function deleteTask(input: unknown) {
  return run(OFFICE, z.object({ id }), input, (d, { rpc }) => rpc("delete_task", { p_id: d.id }));
}

const quote = z.object({
  id: optionalId, lead_id: optionalId, owner_id: optionalId, customer_name: text("Customer name", 160), phone, email,
  valid_days: z.coerce.number().int("Use whole days.").min(1, "Validity must be at least 1 day.").max(365, "Validity can be up to 365 days."), notes: optionalText(4000),
  lines: z.array(z.object({ service_id: id, qty: z.coerce.number().int("Quantity must be a whole number.").min(1, "Quantity must be at least 1.").max(100000), discount: amount("Discount") })).min(1, "Add at least one service.").max(50),
  send: z.boolean().optional().default(false),
});
export async function saveQuote(input: unknown) {
  return run(OFFICE, quote, input, async ({ id, send, ...p }, { rpc }) => {
    const saved = await rpc<string>("save_quote", { p_id: id, p });
    if (send) await rpc("set_quote_status", { p_id: saved, p_status: "Sent" });
    return { id: saved };
  });
}
export async function setQuoteStatus(input: unknown) {
  return run(OFFICE, z.object({ id, status: z.enum(["Sent", "Accepted", "Rejected"]) }), input, (d, { rpc }) => rpc<StageMoved>("set_quote_status", { p_id: d.id, p_status: d.status }));
}
export async function deleteQuote(input: unknown) {
  return run(OFFICE, z.object({ id }), input, (d, { rpc }) => rpc("delete_quote", { p_id: d.id }));
}

export async function noteDownload(input: unknown) {
  return run(ALL, z.object({ kind: z.enum(["invoice", "quotation"]), id }), input, (d, { rpc }) => rpc("log_download", { p_kind: d.kind, p_id: d.id }));
}
