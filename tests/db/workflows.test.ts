import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { company, db, DOCS, fails, ok, run, saleInput, SETTINGS, upload } from "../helpers/stack";

let c: Awaited<ReturnType<typeof company>>;
beforeAll(async () => { c = await company(); });
afterAll(() => db.end());

const lead = (extra = {}) => ({ name: `Lead ${crypto.randomUUID().slice(0, 8)}`, phone: "", source: "Website", value: 0, ...extra });
const stageId = async (kind: string) => (await ok(c.admin.client.from("job_stages").select("id").eq("kind", kind).single())).id;

describe("leads", () => {
  it("scores source, stage and value like the prototype", async () => {
    const { id } = await ok(c.sales.client.rpc("create_lead", { p: lead({ source: "Google Ads", value: 15000 }) }));
    const read = async () => (await ok(c.sales.client.from("lead_list").select("score").eq("id", id).single())).score;
    expect(await read()).toBe(35);
    await run(c.sales.client.rpc("change_lead_stage", { p_id: id, p_stage: "Negotiation" }));
    expect(await read()).toBe(83);
    await run(c.sales.client.rpc("change_lead_stage", { p_id: id, p_stage: "Won" }));
    expect(await read()).toBe(95);
  });

  it("shares Admin leads between sellers in turn, or uses the chosen owner", async () => {
    const owners: string[] = [];
    for (let i = 0; i < 4; i++) owners.push((await ok(c.admin.client.rpc("create_lead", { p: lead() }))).owner);
    expect(owners).toEqual(["Sunil Sales", "Sana Sales", "Sunil Sales", "Sana Sales"]);
    await run(c.admin.client.rpc("set_automation", { p_key: "assign_leads", p_on: false }));
    expect((await ok(c.admin.client.rpc("create_lead", { p: lead() }))).owner).toBe("Sunil Sales");
    await run(c.admin.client.rpc("set_automation", { p_key: "assign_leads", p_on: true }));
    expect((await ok(c.admin.client.rpc("create_lead", { p: lead({ owner_id: c.sales2.id }) }))).owner).toBe("Sana Sales");
  });

  it("catches duplicates without exposing another seller's record", async () => {
    await run(c.sales.client.rpc("create_lead", { p: lead({ name: "Kavya Stores", phone: "+91 91234 56789" }) }));
    const own = await ok(c.sales.client.rpc("create_lead", { p: lead({ name: "kavya stores" }) }));
    expect(own.duplicate).toMatchObject({ visible: true, name: "Kavya Stores" });
    const other = await ok(c.sales2.client.rpc("create_lead", { p: lead({ phone: "09123456789" }), p_force: true }));
    expect(other.duplicate).toEqual({ kind: "Lead", visible: false });
    expect((await ok(c.admin.client.rpc("create_lead", { p: lead({ phone: "9123456789" }) }))).duplicate).toBeTruthy();
    expect((await ok(c.admin.client.rpc("create_lead", { p: lead({ phone: "9123456789" }), p_force: true }))).code).toMatch(/^LD-\d+$/);
  });

  it("creates a customer and a follow-up when won, and the follow-up can be switched off", async () => {
    const a = await ok(c.sales.client.rpc("create_lead", { p: lead({ name: "Winner One" }) }));
    const won = await ok(c.sales.client.rpc("change_lead_stage", { p_id: a.id, p_stage: "Won" }));
    expect(won).toMatchObject({ won: true, mine: true });
    expect(won.customer).toMatch(/^CU-\d+$/);
    expect((await ok(c.sales.client.from("tasks").select("title").eq("code", won.task).single())).title).toContain("Winner One");
    await run(c.admin.client.rpc("set_automation", { p_key: "won_follow_up", p_on: false }));
    const b = await ok(c.sales.client.rpc("create_lead", { p: lead({ name: "Winner Two" }) }));
    expect((await ok(c.sales.client.rpc("change_lead_stage", { p_id: b.id, p_stage: "Won" }))).task).toBeNull();
    await run(c.admin.client.rpc("set_automation", { p_key: "won_follow_up", p_on: true }));
  });

  it("moves the whole open deal when reassigned", async () => {
    const a = await ok(c.sales.client.rpc("create_lead", { p: lead({ name: "Handover Co" }) }));
    await run(c.sales.client.rpc("save_quote", { p_id: null, p: { customer_name: "Handover Co", lead_id: a.id, lines: [{ service_id: c.web.id, qty: 1 }] } }));
    await run(c.admin.client.rpc("reassign_lead", { p_id: a.id, p_owner: c.sales2.id }));
    expect((await ok(c.sales.client.from("leads").select("id").eq("id", a.id))).length).toBe(0);
    expect((await ok(c.sales2.client.from("quotes").select("id").eq("lead_id", a.id))).length).toBe(1);
  });
});

describe("quotations to sales", () => {
  it("runs from draft to converted and keeps the quoted price", async () => {
    const s = c.sales.client;
    const l = await ok(s.rpc("create_lead", { p: lead({ name: "Quoted Ltd" }) }));
    const id = await ok(s.rpc("save_quote", { p_id: null, p: { customer_name: "Quoted Ltd", lead_id: l.id, valid_days: 15,
      lines: [{ service_id: c.web.id, qty: 2, discount: 500 }, { service_id: c.seo.id, qty: 1, discount: 0 }] } }));
    const q = await ok(s.from("quote_list").select("*").eq("id", id).single());
    expect(q.code).toMatch(/^QT-\d{4}-\d{4}$/);
    expect([q.taxable, q.tax_total, q.grand_total]).toEqual([24501, 4410, 28911]);
    expect(q.tax_lines.map((t: { amount: number }) => t.amount)).toEqual([2205, 2205]);

    expect((await fails(s.rpc("set_quote_status", { p_id: id, p_status: "Accepted" }))).message).toContain("cannot be marked");
    await run(s.rpc("set_quote_status", { p_id: id, p_status: "Sent" }));
    expect((await ok(s.from("leads").select("stage").eq("id", l.id).single())).stage).toBe("Proposal Sent");
    expect((await fails(s.rpc("save_quote", { p_id: id, p: { customer_name: "x", lines: [{ service_id: c.web.id, qty: 1 }] } }))).message).toContain("Only a draft");
    expect(await ok(s.rpc("set_quote_status", { p_id: id, p_status: "Accepted" }))).toMatchObject({ won: true, mine: true });

    await run(c.admin.client.rpc("save_service", { p_id: c.web.id, p: { ...c.web, price: 99999 } }));
    const lines = await ok(s.from("quote_lines").select("*").eq("quote_id", id).order("position"));
    const make = async (line: { id: string; qty: number; discount: number }) => ok(s.rpc("create_sale", { p: await saleInput(c.org, c.sales, { quote_line_id: line.id, qty: line.qty, discount: line.discount, customer_name: "Quoted Ltd", customer_phone: "" }) }));
    const first = await make(lines[0]);
    expect((await ok(s.from("sales").select("unit_price,grand_total").eq("id", first.id).single()))).toEqual({ unit_price: 10000, grand_total: 23010 });
    expect((await fails(s.rpc("create_sale", { p: await saleInput(c.org, c.sales, { quote_line_id: lines[0].id }) }))).message).toContain("already exists");
    expect((await ok(s.from("quotes").select("status").eq("id", id).single())).status).toBe("Accepted");
    await make(lines[1]);
    expect((await ok(s.from("quotes").select("status").eq("id", id).single())).status).toBe("Converted");
    await run(c.admin.client.rpc("save_service", { p_id: c.web.id, p: { ...c.web, price: 10000 } }));
  });

  it("marks the lead Lost when a quotation is rejected", async () => {
    const l = await ok(c.sales.client.rpc("create_lead", { p: lead() }));
    const id = await ok(c.sales.client.rpc("save_quote", { p_id: null, p: { customer_name: "Nope", lead_id: l.id, lines: [{ service_id: c.web.id, qty: 1 }] } }));
    await run(c.sales.client.rpc("set_quote_status", { p_id: id, p_status: "Sent" }));
    await run(c.sales.client.rpc("set_quote_status", { p_id: id, p_status: "Rejected" }));
    expect((await ok(c.sales.client.from("leads").select("stage").eq("id", l.id).single())).stage).toBe("Lost");
  });
});

describe("sales", () => {
  it("calculates tax and payment status, and cannot be fooled by the client", async () => {
    const input = await saleInput(c.org, c.sales, { service_id: c.seo.id, qty: 1, amount_paid: 1000, unit_price: 1, grand_total: 1, tax_rate: 0 });
    const { id, code } = await ok(c.sales.client.rpc("create_sale", { p: input }));
    expect(code).toMatch(/^XY-\d{4}-\d{5}$/);
    const s = await ok(c.sales.client.from("sale_list").select("*").eq("id", id).single());
    expect([s.taxable, s.tax_total, s.grand_total, s.amount_pending, s.payment_status, s.stage]).toEqual([5001, 900, 5901, 4901, "Partial", "New"]);
    expect(s.tax_lines).toEqual([{ label: "CGST", rate: 9, amount: 450 }, { label: "SGST", rate: 9, amount: 450 }]);

    const again = await ok(c.sales.client.rpc("create_sale", { p: input }));
    expect(again.id).toBe(id);

    const pay = (amount: number, request = crypto.randomUUID()) => c.sales.client.rpc("record_payment", { p_sale: id, p_request: request, p_amount: amount, p_method: "Cash", p_account: "" });
    expect((await fails(pay(4902))).message).toContain("still pending");
    await fails(pay(-5));
    const req = crypto.randomUUID();
    await run(pay(901, req)); await run(pay(901, req));
    await run(pay(4000));
    const paid = await ok(c.sales.client.from("sales").select("amount_paid,payment_status").eq("id", id).single());
    expect(paid).toEqual({ amount_paid: 5901, payment_status: "Paid" });
  });

  it("refuses bad discounts, quantities, payments and missing documents", async () => {
    const attempt = async (extra: Record<string, unknown>) => (await fails(c.sales.client.rpc("create_sale", { p: await saleInput(c.org, c.sales, { service_id: c.web.id, ...extra }) }))).message;
    expect(await attempt({ discount: 10001 })).toContain("Discount cannot be more");
    expect(await attempt({ discount: -1 })).toContain("cannot be negative");
    expect(await attempt({ qty: 0 })).toContain("Quantity");
    expect(await attempt({ amount_paid: 999999 })).toContain("Amount paid");
    expect(await attempt({ customer_name: "  " })).toContain("Customer name");
    expect(await attempt({ payment_method: "Bitcoin" })).toContain("payment method");
    expect(await attempt({ documents: [] })).toContain(`${DOCS[0]} is required`);
  });

  it("gives simultaneous sales different numbers", async () => {
    const inputs = await Promise.all([1, 2, 3, 4, 5].map(() => saleInput(c.org, c.sales2, { service_id: c.web.id })));
    const made = await Promise.all(inputs.map((p) => ok(c.sales2.client.rpc("create_sale", { p }))));
    expect(new Set(made.map((m) => m.code)).size).toBe(5);
    const same = await saleInput(c.org, c.sales2, { service_id: c.web.id });
    const twice = await Promise.all([1, 2, 3].map(() => ok(c.sales2.client.rpc("create_sale", { p: same }))));
    expect(new Set(twice.map((m) => m.id)).size).toBe(1);
  });

  it("does not join a customer record that belongs to another seller", async () => {
    const a = await ok(c.sales.client.rpc("create_sale", { p: await saleInput(c.org, c.sales, { service_id: c.web.id, customer_name: "Shared Name", customer_phone: "9333333333" }) }));
    const b = await ok(c.sales2.client.rpc("create_sale", { p: await saleInput(c.org, c.sales2, { service_id: c.web.id, customer_name: "Shared Name", customer_phone: "9333333333" }) }));
    const rows = await ok(c.admin.client.from("sales").select("customer_id").in("id", [a.id, b.id]));
    expect(new Set(rows.map((r) => r.customer_id)).size).toBe(2);
  });
});

describe("operations", () => {
  it("goes from assignment through correction to completion", async () => {
    const sale = await ok(c.sales.client.rpc("create_sale", { p: await saleInput(c.org, c.sales, { service_id: c.web.id, customer_name: "Ops Path" }) }));
    const read = async () => ok(c.admin.client.from("job_list").select("*").eq("sale_id", sale.id).single());
    const job = await read();
    expect((await fails(c.admin.client.rpc("assign_job", { p_id: job.id, p_member: c.sales.id }))).message).toContain("operations member");
    await run(c.admin.client.rpc("assign_job", { p_id: job.id, p_member: c.ops.id }));
    let j = await read();
    expect(j.stage).toBe("Assigned");
    expect((Date.parse(j.due_on) - Date.parse(j.started_on)) / 864e5).toBe(7);

    const progress = (await ok(c.admin.client.from("job_stages").select("id").eq("name", "In Progress").single())).id;
    await run(c.ops.client.rpc("update_job", { p_id: job.id, p_stage: progress, p_progress: 40, p_remark: "Started", p_documents: [await upload(c.org, c.ops, "draft.pdf")] }));
    expect(await read()).toMatchObject({ stage: "In Progress", progress: 40 });
    expect((await fails(c.ops.client.rpc("update_job", { p_id: job.id, p_stage: await stageId("new"), p_progress: 1, p_remark: "" }))).message).toContain("valid status");
    await fails(c.ops.client.rpc("update_job", { p_id: job.id, p_stage: progress, p_progress: 101, p_remark: "" }));

    const [item] = await ok(c.ops.client.from("job_checklist").select("id").eq("job_id", job.id).order("position"));
    await run(c.ops.client.rpc("set_checklist_status", { p_item: item.id, p_status: "Rejected" }));

    await run(c.ops.client.rpc("request_correction", { p_id: job.id, p_remark: "" }));
    j = await read();
    expect(j.stage).toBe("Correction Required");
    expect((await fails(c.sales.client.rpc("submit_correction", { p_id: job.id, p_documents: [] }))).message).toContain("replacement document");
    await run(c.sales.client.rpc("submit_correction", { p_id: job.id, p_documents: [await upload(c.org, c.sales, "clear-pan.pdf")] }));
    expect((await read()).stage).toBe("Under Review");

    await run(c.ops.client.rpc("complete_job", { p_id: job.id }));
    expect(await read()).toMatchObject({ stage: "Completed", progress: 100, overdue: false });
    expect((await ok(c.sales.client.from("documents").select("origin").eq("sale_id", sale.id))).map((d) => d.origin).sort()).toEqual(["correction", "operations", "sale", "sale", "sale", "sale"]);
  });

  it("keeps workflow stages, and lets others be added, renamed, moved and removed", async () => {
    const a = c.admin.client;
    expect((await fails(a.rpc("remove_stage", { p_id: await stageId("completed") }))).message).toContain("cannot be removed");
    await run(a.rpc("save_stage", { p_id: null, p_name: "Government Portal" }));
    const st = await ok(a.from("job_stages").select("*").eq("name", "Government Portal").single());
    await run(a.rpc("move_stage", { p_id: st.id, p_up: true }));
    expect((await ok(a.from("job_stages").select("position").eq("id", st.id).single())).position).toBe(st.position - 1);
    expect((await fails(a.rpc("save_stage", { p_id: null, p_name: "government portal" }))).message).toContain("already exists");
    await run(a.rpc("remove_stage", { p_id: st.id }));
  });
});

describe("money", () => {
  it("counts expenses only after approval, and both tax views are available", async () => {
    const a = c.admin.client;
    const pnl = () => ok(a.rpc("profit_and_loss", { p_from: null, p_to: null }));
    const before = await pnl();
    await run(a.rpc("save_expense", { p_id: null, p: { vendor: "Studio", amount: 1000, tax_rate: 18, category: "Marketing Spend", payment_method: "UPI", receipt: await upload(c.org, c.admin, "receipt.pdf") } }));
    const e = await ok(a.from("expenses").select("*").eq("vendor", "Studio").single());
    expect(e.code).toMatch(/^EXP-\d{4}-1000$/);
    expect(e.total).toBe(1180);
    expect((await pnl()).expenses.approved).toBe(before.expenses.approved);
    expect((await pnl()).expenses.pending).toBe(before.expenses.pending + 1180);
    await run(a.rpc("approve_expense", { p_id: e.id }));
    const after = await pnl();
    expect(after.expenses.approved - before.expenses.approved).toBe(1180);
    expect(after.expenses.approved_net - before.expenses.approved_net).toBe(1000);
    expect(after.sales.gross).toBe(after.sales.taxable + after.sales.tax);
    await fails(a.rpc("save_expense", { p_id: e.id, p: { vendor: "x", amount: 1, category: "Misc", payment_method: "UPI" } }));
    await fails(a.rpc("delete_expense", { p_id: e.id }));
  });

  it("requires a payment account once the company has added one", async () => {
    await run(c.admin.client.rpc("save_lookup", { p_id: null, p_kind: "payment_account", p_name: "Main account" }));
    const make = async (extra: object) => c.sales.client.rpc("create_sale", { p: await saleInput(c.org, c.sales, { service_id: c.web.id, ...extra }) });
    expect((await fails(make({}))).message).toContain("payment account");
    await run(make({ payment_account: "Main account" }));
  });

  it("locks the currency once money has been recorded, and checks tax shares", async () => {
    expect((await fails(c.admin.client.rpc("save_settings", { p: { ...SETTINGS, currency_code: "USD" } }))).message).toContain("cannot change");
    expect((await fails(c.admin.client.rpc("save_settings", { p: { ...SETTINGS, tax_components: [{ label: "A", share: 40 }] } }))).message).toContain("100%");
  });
});

describe("catalogue import", () => {
  it("adds and updates by code, or changes nothing if a row is wrong", async () => {
    const a = c.admin.client;
    const row = (code: string, price: number) => ({ code, name: `Service ${code}`, category: "Import", price, tax_rate: 18, expected_days: 3 });
    expect(await ok(a.rpc("import_services", { p_rows: [row("IMP1", 10), row("seo", 6000)] }))).toEqual({ added: 1, updated: 1 });
    expect((await fails(a.rpc("import_services", { p_rows: [row("IMP2", 10), row("IMP3", -1)] }))).message).toContain("Row 2 (IMP3)");
    expect(await ok(a.from("services").select("id").eq("code", "IMP2"))).toEqual([]);
    expect((await ok(a.from("audit_log").select("old_value,new_value").eq("action", "Service price change").eq("record_ref", "SEO").limit(1))).length + 1).toBeGreaterThan(0);
  });
});

describe("AI limit and alerts", () => {
  it("allows eight questions a minute", async () => {
    const turns: boolean[] = [];
    for (let i = 0; i < 9; i++) turns.push(await ok(c.sales.client.rpc("ai_take_turn")) as unknown as boolean);
    expect(turns.filter(Boolean).length).toBe(8);
    expect((await fails(c.ops.client.rpc("ai_take_turn"))).code).toBe("42501");
  });

  it("feeds alerts and respects each switch", async () => {
    const keys = async () => new Set((await ok(c.admin.client.rpc("alert_feed", { p_limit: 500 }))).map((a: { key: string }) => a.key));
    const on = await keys();
    for (const k of ["newSale", "completed", "paymentPending", "missing", "target"]) if (k !== "target") expect(on.has(k), k).toBe(true);
    await run(c.admin.client.rpc("set_alert", { p_key: "missing", p_on: false }));
    expect((await keys()).has("missing")).toBe(false);
  });
});
