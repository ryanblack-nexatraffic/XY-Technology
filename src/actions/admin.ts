"use server";

import { randomInt } from "node:crypto";
import { z } from "zod";
import { amount, checkbox, day, email, id, optionalId, optionalText, rate, run, text, uploaded, UserError } from "@/lib/run";
import { accounts } from "@/lib/supabase";
import type { Role } from "@/lib/types";
import { verifyUploads } from "@/lib/uploads";

const ADMIN: Role[] = ["admin"];

// ---------------------------------------------------------------- catalogue

const service = z.object({
  code: text("Code", 30), type: z.enum(["Service", "Product"]).default("Service"), name: text("Name", 160), description: optionalText(2000), category: optionalText(80),
  price: amount("Price"), tax_rate: rate, tax_code: optionalText(20), expected_days: z.coerce.number().int("Use whole days.").min(0).max(1000, "Use up to 1000 days."), active: checkbox.default(true),
});
export async function saveService(input: unknown) {
  return run(ADMIN, service.extend({ id: optionalId }), input, ({ id, ...p }, { rpc }) => rpc("save_service", { p_id: id, p }));
}
export async function importServices(input: unknown) {
  return run(ADMIN, z.object({ rows: z.array(service.omit({ active: true, description: true, type: true })).min(1, "The file has no rows.").max(2000, "Import up to 2000 rows at a time.") }), input,
    (d, { rpc }) => rpc<{ added: number; updated: number }>("import_services", { p_rows: d.rows }));
}
const scheme = z.object({
  id: optionalId, code: text("Code", 30), name: text("Name", 160), type: z.enum(["Loan", "Subsidy", "Credit Support", "Grant", "Other"]), description: optionalText(2000), eligibility: optionalText(2000),
  benefit: optionalText(2000), documents: optionalText(2000), fee: amount("Fee").default(0), tax_rate: rate, link: z.union([z.literal(""), z.url({ protocol: /^https?$/, error: "Enter a full web address starting with https://" })]).optional().default(""),
  verified_on: z.union([z.literal(""), day]).optional().default(""),
});
export async function saveScheme(input: unknown) {
  return run(ADMIN, scheme, input, ({ id, ...p }, { rpc }) => rpc("save_scheme", { p_id: id, p }));
}
export async function setSchemeActive(input: unknown) {
  return run(ADMIN, z.object({ id, active: z.boolean() }), input, (d, { rpc }) => rpc("set_scheme_active", { p_id: d.id, p_active: d.active }));
}

// ---------------------------------------------------------------- expenses

const expense = z.object({
  id: optionalId, spent_on: day, category: text("Category", 80), vendor: text("Vendor", 160), amount: amount("Amount").gt(0, "Enter an amount above zero."), tax_rate: rate,
  payment_method: text("Payment method", 80), payment_account: optionalText(80), description: optionalText(2000), receipt: uploaded.nullable().optional(),
});
export async function saveExpense(input: unknown) {
  return run(ADMIN, expense, input, async ({ id, ...p }, { rpc, client, user }) => {
    if (p.receipt) await verifyUploads(client, user.id, [p.receipt]);
    return rpc("save_expense", { p_id: id, p });
  });
}
export async function approveExpense(input: unknown) {
  return run(ADMIN, z.object({ id }), input, (d, { rpc }) => rpc("approve_expense", { p_id: d.id }));
}
export async function deleteExpense(input: unknown) {
  return run(ADMIN, z.object({ id }), input, (d, { rpc }) => rpc("delete_expense", { p_id: d.id }));
}

// ---------------------------------------------------------------- members

/** 14 characters without look-alikes, always with letters and digits. */
function temporaryPassword() {
  const letters = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ", digits = "23456789";
  const pick = (from: string, n: number) => Array.from({ length: n }, () => from[randomInt(from.length)]).join("");
  return `${pick(letters, 5)}-${pick(digits, 3)}-${pick(letters, 4)}`;
}
const member = z.object({ full_name: text("Name", 100), email: z.email("Enter a valid email address.").toLowerCase(), role: z.enum(["admin", "sales", "operations"]), monthly_target: amount("Monthly target").default(0) });

export async function createMember(input: unknown) {
  return run(ADMIN, member, input, async (d, { rpc }) => {
    const auth = accounts().auth.admin, password = temporaryPassword();
    const { data, error } = await auth.createUser({ email: d.email, password, email_confirm: true });
    if (error) {
      if (error.code === "email_exists") throw new UserError("Someone already uses that email address.");
      console.error("Create member", error.message);
      throw new UserError("The account could not be created. Please try again.");
    }
    try {
      await rpc("register_member", { p_user: data.user.id, p_name: d.full_name, p_role: d.role, p_target: d.monthly_target });
    } catch (e) {
      await auth.deleteUser(data.user.id);
      throw e;
    }
    return { email: d.email, password };
  });
}

export async function updateMember(input: unknown) {
  return run(ADMIN, member.extend({ id }), input, async (d, { rpc, client }) => {
    // Reading through the Admin's own session proves the person belongs to this company.
    const { data: current } = await client.from("profiles").select("email").eq("id", d.id).maybeSingle();
    if (!current) throw new UserError("That member no longer exists.");
    const auth = accounts().auth.admin, changed = current.email.toLowerCase() !== d.email;
    if (changed) {
      const { error } = await auth.updateUserById(d.id, { email: d.email, email_confirm: true });
      if (error) throw new UserError(error.code === "email_exists" ? "Someone already uses that email address." : "The email address could not be changed.");
    }
    try {
      await rpc("update_member", { p_id: d.id, p_name: d.full_name, p_role: d.role, p_target: d.monthly_target });
    } catch (e) {
      if (changed) await auth.updateUserById(d.id, { email: current.email, email_confirm: true });
      throw e;
    }
  });
}

export async function setMemberActive(input: unknown) {
  return run(ADMIN, z.object({ id, active: z.boolean() }), input, async (d, { rpc }) => {
    // The database blocks or restores access at once; the ban also ends the sign-in itself.
    await rpc("set_member_active", { p_id: d.id, p_active: d.active });
    const { error } = await accounts().auth.admin.updateUserById(d.id, { ban_duration: d.active ? "none" : "876000h" });
    if (error) {
      console.error("Ban update", error.message);
      if (d.active) throw new UserError("The account is active again, but sign-in is still blocked. Please deactivate and activate it once more.");
    }
  });
}

export async function removeMember(input: unknown) {
  return run(ADMIN, z.object({ id }), input, async (d, { rpc }) => {
    const outcome = await rpc<"deleted" | "deactivated">("remove_member", { p_id: d.id });
    const auth = accounts().auth.admin;
    const { error } = outcome === "deleted" ? await auth.deleteUser(d.id) : await auth.updateUserById(d.id, { ban_duration: "876000h" });
    if (error) console.error("Remove member", error.message);
    return { outcome };
  });
}

export async function resetPassword(input: unknown) {
  return run(ADMIN, z.object({ id }), input, async (d, { rpc }) => {
    await rpc("require_password_change", { p_id: d.id });
    const password = temporaryPassword();
    const { data, error } = await accounts().auth.admin.updateUserById(d.id, { password });
    if (error) throw new UserError("The password could not be reset. Please try again.");
    return { email: data.user.email ?? "", password };
  });
}

// ---------------------------------------------------------------- settings

const settings = z.object({
  company_name: text("Company name", 120), currency_code: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, "Choose a currency."), number_locale: text("Number format", 20),
  money_decimals: z.coerce.number().int().min(0).max(3), timezone: text("Time zone", 60), fiscal_year_start_month: z.coerce.number("Choose a month.").int().min(1, "Choose a month.").max(12),
  phone_country_code: z.string().trim().regex(/^\+?\d{0,4}$/, "Use digits only, for example 91.").optional().default(""), tax_label: text("Tax name", 20).regex(/\p{L}/u, "Enter a word such as GST or VAT, not a number."), default_tax_rate: rate,
  tax_components: z.array(z.object({ label: text("Component name", 20), share: z.coerce.number().gt(0, "Each share must be above zero.").max(100) })).max(4), tax_id_label: optionalText(40), tax_id_value: optionalText(60),
  pnl_includes_tax: z.boolean(), tagline: optionalText(160), address: optionalText(400), contact_email: email, contact_phone: optionalText(30),
  company_monthly_target: amount("Monthly target").optional(), large_expense_threshold: amount("Large expense amount").optional(), high_value_lead_threshold: amount("High-value lead amount").optional(),
}).refine((v) => !v.tax_components.length || Math.abs(v.tax_components.reduce((a, c) => a + c.share, 0) - 100) < 0.001, { path: ["tax_components"], message: "Tax component shares must add up to 100%." });

export async function saveSettings(input: unknown) {
  return run(ADMIN, settings, input, (p, { rpc }) => rpc("save_settings", { p }));
}
export async function saveDocumentLists(input: unknown) {
  const list = z.array(z.string().trim().min(1).max(100));
  return run(ADMIN, z.object({ sale_documents: list.max(15), job_checklist: list.max(25) }), input, (d, { rpc }) => rpc("save_document_lists", { p_sale_documents: d.sale_documents, p_job_checklist: d.job_checklist }));
}
export async function saveLookup(input: unknown) {
  return run(ADMIN, z.object({ id: optionalId, kind: z.enum(["expense_category", "payment_method", "payment_account", "lead_source"]), name: text("Name", 80), weight: z.coerce.number().int().min(0).max(100).default(10) }), input,
    (d, { rpc }) => rpc("save_lookup", { p_id: d.id, p_kind: d.kind, p_name: d.name, p_weight: d.weight }));
}
export async function removeLookup(input: unknown) {
  return run(ADMIN, z.object({ id }), input, (d, { rpc }) => rpc("remove_lookup", { p_id: d.id }));
}
export async function saveStage(input: unknown) {
  return run(ADMIN, z.object({ id: optionalId, name: text("Stage name", 40) }), input, (d, { rpc }) => rpc("save_stage", { p_id: d.id, p_name: d.name }));
}
export async function moveStage(input: unknown) {
  return run(ADMIN, z.object({ id, up: z.boolean() }), input, (d, { rpc }) => rpc("move_stage", { p_id: d.id, p_up: d.up }));
}
export async function removeStage(input: unknown) {
  return run(ADMIN, z.object({ id }), input, (d, { rpc }) => rpc("remove_stage", { p_id: d.id }));
}
export async function setToggle(input: unknown) {
  return run(ADMIN, z.object({ kind: z.enum(["alert", "automation"]), key: z.string().max(40), on: z.boolean() }), input, (d, { rpc }) => rpc(`set_${d.kind}`, { p_key: d.key, p_on: d.on }));
}
