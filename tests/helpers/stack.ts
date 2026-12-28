import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import pg from "pg";

// The Supabase CLI's published local defaults. They only work against a stack on this machine.
export const API_URL = process.env.TEST_SUPABASE_URL ?? "http://127.0.0.1:54321";
export const PUBLISHABLE = process.env.TEST_SUPABASE_PUBLISHABLE_KEY ?? "";
export const SECRET = process.env.TEST_SUPABASE_SECRET_KEY ?? "";
const DB_URL = process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

for (const url of [API_URL, DB_URL]) {
  if (!["127.0.0.1", "localhost"].includes(new URL(url).hostname)) {
    throw new Error("Tests erase all data, so they only run against a local Supabase.");
  }
}

export const PASSWORD = "Test-pass-2031";
export const service = createClient(API_URL, SECRET, { auth: { persistSession: false, autoRefreshToken: false } });
export const db = new pg.Pool({ connectionString: DB_URL, max: 4 });

export async function wipe() {
  await db.query("truncate public.organizations, app.counters cascade");
  await db.query("delete from auth.users");
  await db.query("begin; set local storage.allow_delete_query = 'true'; delete from storage.objects; commit").catch(async () => {
    await db.query("rollback");
  });
}

export const newClient = () => createClient(API_URL, PUBLISHABLE, { auth: { persistSession: false, autoRefreshToken: false } });

export async function authUser(email: string) {
  const { data, error } = await service.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true });
  if (error) throw error;
  return data.user.id;
}

export async function signIn(email: string) {
  const client = newClient();
  const { error } = await client.auth.signInWithPassword({ email, password: PASSWORD });
  if (error) throw error;
  return client;
}

export async function ok<T>(promise: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<NonNullable<T>> {
  const { data, error } = await promise;
  if (error) throw new Error(error.message);
  return data as NonNullable<T>;
}

export async function fails(promise: PromiseLike<{ error: { message: string; code?: string } | null }>) {
  const { error } = await promise;
  if (!error) throw new Error("Expected this call to be refused, but it succeeded.");
  return error;
}

export const SETTINGS = {
  company_name: "Test Company", currency_code: "INR", number_locale: "en-IN", money_decimals: 0, timezone: "Asia/Kolkata",
  fiscal_year_start_month: 4, phone_country_code: "91", tax_label: "GST", default_tax_rate: 18,
  tax_components: [{ label: "CGST", share: 50 }, { label: "SGST", share: 50 }], pnl_includes_tax: true,
};

export type Person = { id: string; email: string; client: SupabaseClient };

/** A configured company with one Admin, two sales and two operations members. */
export async function company() {
  await wipe();
  const adminId = await authUser("admin@example.test");
  const org = await ok(service.rpc("bootstrap_company", { p_user: adminId, p_company: "Test Company", p_name: "Asha Admin" }));
  await ok(service.rpc("clear_password_flag", { p_user: adminId }).then((r) => ({ ...r, data: true })));
  const admin: Person = { id: adminId, email: "admin@example.test", client: await signIn("admin@example.test") };
  await run(admin.client.rpc("save_settings", { p: SETTINGS }));
  const member = async (email: string, name: string, role: string): Promise<Person> => {
    const id = await authUser(email);
    await run(admin.client.rpc("register_member", { p_user: id, p_name: name, p_role: role, p_target: role === "sales" ? 100000 : 0 }));
    await run(service.rpc("clear_password_flag", { p_user: id }));
    return { id, email, client: await signIn(email) };
  };
  const sales = await member("sales1@example.test", "Sunil Sales", "sales");
  const sales2 = await member("sales2@example.test", "Sana Sales", "sales");
  const ops = await member("ops1@example.test", "Omar Ops", "operations");
  const ops2 = await member("ops2@example.test", "Olive Ops", "operations");
  await run(admin.client.rpc("save_service", { p_id: null, p: { code: "WEB", name: "Website build", category: "Digital", price: 10000, tax_rate: 18, expected_days: 7 } }));
  await run(admin.client.rpc("save_service", { p_id: null, p: { code: "SEO", name: "SEO plan", category: "Digital", price: 5001, tax_rate: 18, expected_days: 5 } }));
  const services = await ok(admin.client.from("services").select("*").order("code"));
  return { org: org as string, admin, sales, sales2, ops, ops2, seo: services[0], web: services[1] };
}

export async function run(promise: PromiseLike<{ error: { message: string } | null }>) {
  const { error } = await promise;
  if (error) throw new Error(error.message);
}

export const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF");

export async function upload(org: string, who: Person, name = "file.pdf") {
  const path = `${org}/${who.id}/${crypto.randomUUID()}.pdf`;
  const { error } = await who.client.storage.from("documents").upload(path, PDF, { contentType: "application/pdf" });
  if (error) throw error;
  return { path, file_name: name };
}

export const DOCS = ["Aadhaar Card", "PAN Card", "Company Incorporation Certificate", "GST Certificate"];

export async function saleInput(org: string, who: Person, extra: Record<string, unknown>) {
  return {
    request_id: crypto.randomUUID(), qty: 1, discount: 0, amount_paid: 0, payment_method: "UPI", customer_name: "Meera Traders",
    customer_phone: "98765 43210", documents: await Promise.all(DOCS.map(async (label) => ({ label, ...(await upload(org, who, `${label}.pdf`)) }))), ...extra,
  };
}
