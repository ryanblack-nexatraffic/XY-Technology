import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { authUser, company, db, fails, newClient, ok, run, saleInput, service, signIn, upload, type Person } from "../helpers/stack";

let c: Awaited<ReturnType<typeof company>>;
let sale: { id: string; code: string };
let job: { id: string };
const TABLES = ["organizations", "org_settings", "profiles", "lookups", "job_stages", "services", "schemes", "leads", "customers", "customer_notes", "quotes",
  "quote_lines", "sales", "payments", "jobs", "job_checklist", "job_remarks", "job_events", "expenses", "documents", "tasks", "audit_log"];
const VIEWS = ["lead_list", "job_list", "sale_list", "quote_list", "customer_list", "task_list"];
const count = async (p: Person, table: string) => (await ok(p.client.from(table).select("*"))).length;

beforeAll(async () => {
  c = await company();
  await run(c.sales.client.rpc("create_lead", { p: { name: "Private Lead", phone: "9000000001", source: "Website", value: 100 } }));
  sale = await ok(c.sales.client.rpc("create_sale", { p: await saleInput(c.org, c.sales, { service_id: c.web.id, amount_paid: 1800 }) }));
  job = (await ok(c.admin.client.from("jobs").select("id").single()));
  await run(c.admin.client.rpc("assign_job", { p_id: job.id, p_member: c.ops.id }));
  await run(c.admin.client.rpc("save_expense", { p_id: null, p: { vendor: "Landlord", amount: 500, category: "Office Rent", payment_method: "Cash" } }));
  const customer = await ok(c.sales.client.from("customers").select("id").single());
  await run(c.sales.client.rpc("add_customer_note", { p_id: customer.id, p_body: "Prefers calls" }));
});
afterAll(() => db.end());

describe("database is closed by default", () => {
  it("has RLS on every public table", async () => {
    const { rows } = await db.query("select relname from pg_class where relnamespace='public'::regnamespace and relkind='r' and not relrowsecurity");
    expect(rows).toEqual([]);
    const all = await db.query("select count(*)::int n from pg_class where relnamespace='public'::regnamespace and relkind='r'");
    expect(all.rows[0].n).toBe(TABLES.length);
  });

  it("gives browsers read access only", async () => {
    const { rows } = await db.query(`select grantee, table_name, privilege_type from information_schema.role_table_grants
      where table_schema in ('public','app') and grantee in ('anon','authenticated','PUBLIC') and not (grantee='authenticated' and privilege_type='SELECT')`);
    expect(rows).toEqual([]);
  });

  it("lets anonymous visitors execute nothing", async () => {
    const { rows } = await db.query(`select p.oid::regprocedure::text f from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where n.nspname in ('public','app') and has_function_privilege('anon', p.oid, 'execute')`);
    expect(rows).toEqual([]);
  });

  it("keeps internal and server functions away from signed-in users", async () => {
    const { rows } = await db.query(`select p.proname f from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where has_function_privilege('authenticated', p.oid, 'execute') and (n.nspname='app' or p.proname in ('bootstrap_company','clear_password_flag')) order by 1`);
    expect(rows.map((r) => r.f)).toEqual(["org_id", "path_attached", "role", "today"]);
  });

  it("pins the search path of every privileged function", async () => {
    const { rows } = await db.query(`select p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace
      where n.nspname in ('public','app') and p.prosecdef and not coalesce(p.proconfig::text,'') like '%search_path%'`);
    expect(rows).toEqual([]);
  });

  it("refuses anonymous reads of everything", async () => {
    const anon = newClient();
    for (const t of [...TABLES, ...VIEWS]) expect((await fails(anon.from(t).select("*"))).code, t).toBe("42501");
  });

  it("refuses direct writes, even from an Admin", async () => {
    for (const p of [c.admin, c.sales, c.ops]) {
      expect((await fails(p.client.from("sales").update({ amount_paid: 1 }).eq("id", sale.id))).code).toBe("42501");
      expect((await fails(p.client.from("profiles").update({ role: "admin" }).eq("id", p.id))).code).toBe("42501");
      expect((await fails(p.client.from("audit_log").delete().gt("id", 0))).code).toBe("42501");
    }
  });
});

describe("role visibility", () => {
  it("Admin sees company records", async () => {
    for (const t of ["leads", "sales", "jobs", "expenses", "audit_log", "payments", "customers"]) expect(await count(c.admin, t), t).toBeGreaterThan(0);
  });

  it("a seller sees only their own work", async () => {
    for (const t of ["leads", "sales", "jobs", "payments", "customers", "customer_notes", "documents", "job_checklist", "job_events"]) {
      expect(await count(c.sales, t), t).toBeGreaterThan(0);
      expect(await count(c.sales2, t), t).toBe(0);
    }
    for (const v of ["lead_list", "job_list", "sale_list", "customer_list"]) expect(await count(c.sales2, v), v).toBe(0);
  });

  it("sellers and operations cannot see finance, audit or other people", async () => {
    for (const p of [c.sales, c.ops]) {
      for (const t of ["expenses", "audit_log", "schemes"]) expect(await count(p, t), t).toBe(0);
      expect(await ok(p.client.from("profiles").select("id"))).toEqual([{ id: p.id }]);
    }
  });

  it("operations sees the assigned job and its files, but no price, customer or lead", async () => {
    expect(await count(c.ops, "jobs")).toBe(1);
    expect(await count(c.ops, "documents")).toBe(4);
    for (const t of ["sales", "payments", "customers", "leads", "quotes", "services", "tasks"]) expect(await count(c.ops, t), t).toBe(0);
    for (const t of ["jobs", "documents", "job_checklist", "job_events"]) expect(await count(c.ops2, t), t).toBe(0);
  });

  it("dashboard totals follow the same limits", async () => {
    expect((await ok(c.admin.client.rpc("dashboard"))).sales.count).toBe(1);
    expect((await ok(c.sales2.client.rpc("dashboard"))).sales.count).toBe(0);
    const ops = await ok(c.ops.client.rpc("dashboard"));
    expect(ops.sales.total).toBe(0);
    expect(ops.jobs.total).toBe(1);
    expect((await ok(c.sales.client.rpc("profit_and_loss", { p_from: null, p_to: null }))).expenses.approved).toBe(0);
    expect(await ok(c.sales.client.rpc("alert_feed"))).toEqual([]);
  });

  it("search returns only visible records", async () => {
    expect((await ok(c.sales.client.rpc("search_all", { p_query: "Meera" }))).length).toBeGreaterThan(0);
    expect(await ok(c.sales2.client.rpc("search_all", { p_query: "Meera" }))).toEqual([]);
    expect(await ok(c.sales.client.rpc("search_all", { p_query: "sales2@" }))).toEqual([]);
    expect(await ok(c.sales.client.rpc("search_all", { p_query: "%%" }))).toEqual([]);
  });
});

describe("role actions", () => {
  it("only an Admin manages people, settings, catalogue and money out", async () => {
    for (const p of [c.sales, c.ops]) {
      const calls = [
        p.client.rpc("save_settings", { p: {} }), p.client.rpc("update_member", { p_id: p.id, p_name: "x", p_role: "admin", p_target: 0 }),
        p.client.rpc("register_member", { p_user: p.id, p_name: "x", p_role: "admin" }), p.client.rpc("save_service", { p_id: null, p: {} }),
        p.client.rpc("save_expense", { p_id: null, p: {} }), p.client.rpc("assign_job", { p_id: job.id, p_member: c.ops2.id }),
        p.client.rpc("set_automation", { p_key: "assign_leads", p_on: false }), p.client.rpc("remove_member", { p_id: c.admin.id }),
        p.client.rpc("bootstrap_company", { p_user: p.id, p_company: "x", p_name: "x" }), p.client.rpc("clear_password_flag", { p_user: p.id }),
      ];
      for (const call of calls) expect((await fails(call)).code).toBe("42501");
    }
  });

  it("a seller cannot touch another seller's records", async () => {
    const lead = await ok(c.sales.client.from("leads").select("id").single());
    const calls = [
      c.sales2.client.rpc("change_lead_stage", { p_id: lead.id, p_stage: "Won" }), c.sales2.client.rpc("update_lead", { p_id: lead.id, p: { name: "x", source: "Website" } }),
      c.sales2.client.rpc("record_payment", { p_sale: sale.id, p_request: crypto.randomUUID(), p_amount: 1, p_method: "Cash", p_account: "" }),
      c.sales2.client.rpc("submit_correction", { p_id: job.id, p_documents: [] }), c.sales2.client.rpc("log_download", { p_kind: "invoice", p_id: sale.id }),
      c.sales.client.rpc("reassign_lead", { p_id: lead.id, p_owner: c.sales2.id }),
    ];
    for (const call of calls) expect((await fails(call)).code).toBe("42501");
  });

  it("only the assigned operations member works a job", async () => {
    for (const p of [c.ops2, c.admin, c.sales]) expect((await fails(p.client.rpc("complete_job", { p_id: job.id }))).code).toBe("42501");
  });

  it("only sales creates sales", async () => {
    for (const p of [c.admin, c.ops]) expect((await fails(p.client.rpc("create_sale", { p: {} }))).code).toBe("42501");
  });
});

describe("private files", () => {
  it("opens for the seller, the assigned member and the Admin only", async () => {
    const [doc] = await ok(c.sales.client.from("documents").select("path").limit(1));
    for (const p of [c.admin, c.sales, c.ops]) expect((await p.client.storage.from("documents").createSignedUrl(doc.path, 30)).error).toBeNull();
    for (const p of [c.sales2, c.ops2]) expect((await p.client.storage.from("documents").createSignedUrl(doc.path, 30)).error).not.toBeNull();
    expect((await fetch(`${process.env.TEST_SUPABASE_URL ?? "http://127.0.0.1:54321"}/storage/v1/object/public/documents/${doc.path}`)).ok).toBe(false);
  });

  it("rejects uploads into another folder and unsafe types", async () => {
    const body = Buffer.from("x");
    const bucket = c.sales2.client.storage.from("documents");
    expect((await bucket.upload(`${c.org}/${c.sales.id}/a.pdf`, body, { contentType: "application/pdf" })).error).not.toBeNull();
    expect((await bucket.upload(`${c.org}/${c.sales2.id}/a.html`, body, { contentType: "text/html" })).error).not.toBeNull();
  });

  it("does not let an attached file be replaced or removed, or someone else's upload be claimed", async () => {
    const [doc] = await ok(c.sales.client.from("documents").select("path").limit(1));
    const bucket = c.sales.client.storage.from("documents");
    await bucket.remove([doc.path]);
    expect((await bucket.createSignedUrl(doc.path, 30)).error).toBeNull();
    expect((await bucket.update(doc.path, Buffer.from("x"), { contentType: "application/pdf" })).error).not.toBeNull();
    const mine = await upload(c.org, c.sales);
    const input = await saleInput(c.org, c.sales2, { service_id: c.web.id });
    input.documents[0] = { label: "Aadhaar Card", ...mine };
    expect((await fails(c.sales2.client.rpc("create_sale", { p: input }))).message).toContain("did not finish uploading");
  });
});

describe("accounts", () => {
  it("shows nothing until a temporary password is replaced", async () => {
    const id = await authUser("new@example.test");
    await run(c.admin.client.rpc("register_member", { p_user: id, p_name: "New Person", p_role: "sales" }));
    const client = await signIn("new@example.test");
    expect((await ok(client.from("profiles").select("must_change_password"))).length).toBe(1);
    for (const t of ["services", "leads", "org_settings", "organizations"]) expect(await ok(client.from(t).select("*")), t).toEqual([]);
    await fails(client.rpc("create_lead", { p: { name: "x", source: "Website" } }));
    await run(service.rpc("clear_password_flag", { p_user: id }));
    expect((await ok(client.from("services").select("id"))).length).toBe(2);
  });

  it("locks out a deactivated member at once, even with a live session", async () => {
    await run(c.admin.client.rpc("set_member_active", { p_id: c.sales2.id, p_active: false }));
    for (const t of ["services", "org_settings"]) expect(await count(c.sales2, t)).toBe(0);
    expect((await fails(c.sales2.client.rpc("create_lead", { p: { name: "x", source: "Website" } }))).code).toBe("42501");
    await run(c.admin.client.rpc("set_member_active", { p_id: c.sales2.id, p_active: true }));
  });

  it("gives an auth account without a profile nothing", async () => {
    await authUser("stranger@example.test");
    const client = await signIn("stranger@example.test");
    for (const t of [...TABLES, ...VIEWS]) expect(await ok(client.from(t).select("*")), t).toEqual([]);
  });

  it("always keeps one active Admin, and cannot be set up twice", async () => {
    expect((await fails(c.admin.client.rpc("update_member", { p_id: c.admin.id, p_name: "A", p_role: "sales", p_target: 0 }))).message).toContain("at least one active Admin");
    await fails(c.admin.client.rpc("set_member_active", { p_id: c.admin.id, p_active: false }));
    expect((await fails(service.rpc("bootstrap_company", { p_user: c.sales.id, p_company: "B", p_name: "B" }))).message).toContain("already exists");
  });

  it("deactivates instead of deleting a member who has records", async () => {
    expect(await ok(c.admin.client.rpc("remove_member", { p_id: c.ops2.id }))).toBe("deleted");
    expect(await ok(c.admin.client.rpc("remove_member", { p_id: c.ops.id }))).toBe("deactivated");
  });
});

describe("company isolation", () => {
  it("keeps a second company completely separate", async () => {
    const other = await authUser("other@example.test");
    const { rows } = await db.query("insert into public.organizations(name) values('Other Co') returning id");
    await db.query("insert into public.org_settings(org_id) values($1)", [rows[0].id]);
    await db.query("insert into public.profiles(id,org_id,full_name,email,role,must_change_password) values($1,$2,'Other','other@example.test','admin',false)", [other, rows[0].id]);
    const client = await signIn("other@example.test");
    for (const t of ["leads", "sales", "jobs", "customers", "expenses", "audit_log", "documents", "services", "payments", ...VIEWS]) expect(await ok(client.from(t).select("*")), t).toEqual([]);
    expect((await ok(client.from("profiles").select("id"))).length).toBe(1);
    expect((await fails(client.rpc("assign_job", { p_id: job.id, p_member: c.ops.id }))).message).toContain("no longer exists");
    expect((await fails(client.rpc("set_member_active", { p_id: c.sales.id, p_active: false }))).message).toContain("no longer exists");
  });
});
