"use server";

import { z } from "zod";
import { amount, email, id, OFFICE, optionalId, optionalText, phone, run, text, uploaded } from "@/lib/run";
import { verifyUploads } from "@/lib/uploads";

const sale = z.object({
  request_id: id, service_id: optionalId, quote_line_id: optionalId, lead_id: optionalId, customer_name: text("Customer name", 160), customer_phone: phone, customer_email: email,
  qty: z.coerce.number().int("Quantity must be a whole number.").min(1, "Quantity must be at least 1.").max(100000), discount: amount("Discount"), amount_paid: amount("Amount paid"),
  payment_method: text("Payment method", 80), payment_account: optionalText(80), notes: optionalText(4000),
  documents: z.array(uploaded.extend({ label: z.string().max(200) })).max(20),
});
export async function createSale(input: unknown) {
  return run(["sales"], sale, input, async (p, { rpc, client, user }) => {
    await verifyUploads(client, user.id, p.documents);
    return rpc<{ id: string; code: string }>("create_sale", { p });
  });
}
export async function recordPayment(input: unknown) {
  return run(OFFICE, z.object({ sale_id: id, request_id: id, amount: amount("Amount"), method: text("Payment method", 80), account: optionalText(80) }), input,
    (d, { rpc }) => rpc("record_payment", { p_sale: d.sale_id, p_request: d.request_id, p_amount: d.amount, p_method: d.method, p_account: d.account }));
}

export async function assignJob(input: unknown) {
  return run(["admin"], z.object({ id, member_id: id }), input, (d, { rpc }) => rpc("assign_job", { p_id: d.id, p_member: d.member_id }));
}
export async function updateJob(input: unknown) {
  return run(["operations"], z.object({ id, stage_id: id, progress: z.coerce.number().int("Use a whole number.").min(0, "Progress must be between 0 and 100.").max(100, "Progress must be between 0 and 100."), remark: optionalText(2000), documents: z.array(uploaded).max(10) }), input,
    async (d, { rpc, client, user }) => {
      await verifyUploads(client, user.id, d.documents);
      return rpc("update_job", { p_id: d.id, p_stage: d.stage_id, p_progress: d.progress, p_remark: d.remark, p_documents: d.documents });
    });
}
export async function requestCorrection(input: unknown) {
  return run(["operations"], z.object({ id, remark: optionalText(2000) }), input, (d, { rpc }) => rpc("request_correction", { p_id: d.id, p_remark: d.remark }));
}
export async function completeJob(input: unknown) {
  return run(["operations"], z.object({ id }), input, (d, { rpc }) => rpc("complete_job", { p_id: d.id }));
}
export async function setChecklist(input: unknown) {
  return run(["operations"], z.object({ id, status: z.enum(["Missing", "Received", "Verified", "Rejected"]) }), input, (d, { rpc }) => rpc("set_checklist_status", { p_item: d.id, p_status: d.status }));
}
export async function submitCorrection(input: unknown) {
  return run(["sales"], z.object({ id, documents: z.array(uploaded).min(1, "Choose the replacement document first.").max(10) }), input, async (d, { rpc, client, user }) => {
    await verifyUploads(client, user.id, d.documents);
    return rpc("submit_correction", { p_id: d.id, p_documents: d.documents });
  });
}
