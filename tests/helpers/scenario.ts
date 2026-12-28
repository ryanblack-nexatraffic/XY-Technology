import { company, ok, run, saleInput, upload } from "./stack";

const day = (offset: number) => new Date(Date.now() + 5.5 * 3600_000 + offset * 86_400_000).toISOString().slice(0, 10);

/** A small company in the middle of a normal week. Test data only: it never leaves a local database. */
export async function scenario() {
  const c = await company();
  const { admin, sales, sales2, ops, ops2, org } = c;
  const extra = [["GST-REG", "GST registration", "Compliance", 2499, 3], ["TRADEMARK", "Trademark filing", "Legal", 8999, 21], ["ADS", "Google Ads management", "Marketing", 14999, 30]] as const;
  for (const [code, name, category, price, days] of extra) await run(admin.client.rpc("save_service", { p_id: null, p: { code, name, category, price, tax_rate: 18, expected_days: days } }));
  const services = await ok(admin.client.from("services").select("*")) as { id: string; code: string }[];
  const sid = (code: string) => services.find((s) => s.code === code)!.id;
  const lead = async (who: typeof sales, name: string, phone: string, source: string, code: string, value: number, stage?: string) => {
    const r = await ok(who.client.rpc("create_lead", { p: { name, phone, source, service_id: sid(code), value }, p_force: false })) as { id: string };
    if (stage) await run(who.client.rpc("change_lead_stage", { p_id: r.id, p_stage: stage }));
    return r.id;
  };
  await lead(sales, "Kaveri Textiles", "98450 11223", "Google Ads", "WEB", 45000, "Qualified");
  await lead(sales, "Nair Dental Clinic", "98860 45678", "Website", "SEO", 18000, "Contacted");
  await lead(sales, "Malhotra & Sons Hardware, Industrial Estate Branch", "99001 77665", "Manual", "ADS", 120000, "Negotiation");
  await lead(sales, "Blue Lotus Yoga", "97400 33221", "WhatsApp", "GST-REG", 2499);
  await lead(sales2, "Verma Foods", "98111 22334", "Facebook", "TRADEMARK", 9000, "Proposal Sent");
  const quoteLead = await lead(sales, "Iyer Consulting", "98222 99887", "Website", "WEB", 30000, "Qualified");
  const quoteId = await ok(sales.client.rpc("save_quote", { p_id: null, p: { lead_id: quoteLead, customer_name: "Iyer Consulting", phone: "98222 99887", email: "", valid_days: 15, notes: "Includes two rounds of changes.", lines: [{ service_id: sid("WEB"), qty: 1, discount: 500 }, { service_id: sid("SEO"), qty: 3, discount: 0 }] } })) as unknown as string;
  await run(sales.client.rpc("set_quote_status", { p_id: quoteId, p_status: "Sent" }));
  for (const [title, type, offset] of [["Call Kaveri Textiles about the demo", "Call", 0], ["Send proposal to Nair Dental Clinic", "Follow-up", -2], ["Site visit with Malhotra & Sons", "Meeting", 3]] as const)
    await run(sales.client.rpc("save_task", { p_id: null, p: { title, type, due_on: day(offset) } }));
  const sale = async (who: typeof sales, code: string, name: string, phone: string, paid: number, qty = 1) => {
    const r = await ok(who.client.rpc("create_sale", { p: await saleInput(org, who, { service_id: sid(code), customer_name: name, customer_phone: phone, amount_paid: paid, qty }) })) as { id: string };
    return (await ok(admin.client.from("sale_list").select("*").eq("id", r.id).single())) as { id: string; code: string; job_id: string };
  };
  const s1 = await sale(sales, "WEB", "Meera Traders", "98765 43210", 5000), s2 = await sale(sales, "SEO", "Anand Pharmacy", "98765 11111", 5901);
  const s3 = await sale(sales, "TRADEMARK", "Coastal Spices", "98765 22222", 0), s4 = await sale(sales2, "ADS", "Rao Motors", "98765 33333", 10000);
  await sale(sales2, "GST-REG", "Pinnacle Tutors", "98765 44444", 2949);
  for (const [s, who] of [[s1, ops], [s2, ops], [s3, ops2]] as const) await run(admin.client.rpc("assign_job", { p_id: s.job_id, p_member: who.id }));
  const stages = await ok(admin.client.from("job_stages").select("id,name")) as { id: string; name: string }[];
  await run(ops.client.rpc("update_job", { p_id: s1.job_id, p_stage: stages.find((x) => x.name === "In Progress")!.id, p_progress: 45, p_remark: "Home page is ready for review.", p_documents: [{ label: "Draft", ...(await upload(org, ops, "Homepage draft.pdf")) }] }));
  await run(ops.client.rpc("complete_job", { p_id: s2.job_id }));
  await run(ops2.client.rpc("request_correction", { p_id: s3.job_id, p_remark: "The PAN card is not readable. Please upload a clearer copy." }));
  const expense = async (vendor: string, category: string, amount: number, offset: number, approve: boolean) => {
    await run(admin.client.rpc("save_expense", { p_id: null, p: { vendor, category, amount, tax_rate: 18, spent_on: day(offset), payment_method: "Netbanking" } }));
    if (approve) { const e = await ok(admin.client.from("expenses").select("id").eq("vendor", vendor).single()) as { id: string }; await run(admin.client.rpc("approve_expense", { p_id: e.id })); }
  };
  await expense("Skyline Properties", "Office Rent", 15000, -5, true); await expense("Cloudhost India", "Software Subscriptions", 1800, -1, false);
  await run(admin.client.rpc("save_scheme", { p_id: null, p: { code: "PMEGP", name: "Prime Minister's Employment Generation Programme", type: "Subsidy", description: "Credit-linked subsidy for new micro enterprises.", eligibility: "Applicants above 18 years", benefit: "Part of the project cost as a subsidy", documents: "Identity proof, project report", fee: 4999, tax_rate: 18, link: "https://www.kviconline.gov.in", verified_on: day(-10) } }));
  return { ...c, s1, s2, s3, s4, quoteId };
}
