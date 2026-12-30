import { execFileSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";
import { API_URL, SECRET, wipe } from "../helpers/stack";
import { agree, attach, choose, signIn, toast, valueOf } from "./helpers";

test.describe.configure({ mode: "serial" });
const OWN = "My-own-pass-88";
let admin: Page, sales: Page, ops: Page, saleUrl = "";
const temp: Record<string, string> = {};

test.beforeAll(async ({ browser }) => {
  await wipe();
  [admin, sales, ops] = await Promise.all([0, 1, 2].map(async () => (await browser.newContext()).newPage()));
});
test.afterAll(async () => { await Promise.all([admin, sales, ops].map((p) => p?.context().close())); });

async function firstSignIn(page: Page, email: string) {
  await signIn(page, email, temp[email]);
  await expect(page.getByRole("heading", { name: "Choose your own password" })).toBeVisible();
  // Nothing else opens until the temporary password is replaced.
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/change-password/);
  await page.getByLabel("Current password", { exact: true }).fill(temp[email]);
  await page.getByLabel("New password", { exact: true }).fill(OWN);
  await page.getByLabel("Repeat new password", { exact: true }).fill(OWN);
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page).not.toHaveURL(/change-password/);
}

test("the script creates the first Admin once", async () => {
  const create = () => execFileSync("node", ["scripts/create-first-admin.mjs", "--company=Journey Company", "--name=Asha Admin", "--email=owner@example.test"], { env: { ...process.env, SUPABASE_URL: API_URL, SUPABASE_SECRET_KEY: SECRET }, encoding: "utf8", stdio: "pipe" });
  temp["owner@example.test"] = create().match(/Temporary password:\s+(\S+)/)![1];
  expect(create).toThrow(/already exists/);
});

test("the Admin replaces the password and sets up the company", async () => {
  await firstSignIn(admin, "owner@example.test");
  await expect(admin.getByRole("heading", { name: "Set up your company" })).toBeVisible();
  await expect(admin.getByLabel("Currency")).toHaveAttribute("data-value", ""); // nothing is assumed
  await admin.goto("/sales");
  await expect(admin).toHaveURL(/setup/);
  await choose(admin.getByLabel("Currency"), "INR Indian Rupee");
  await choose(admin.getByLabel("Number format"), "1,23,45,678.90 (Indian)");
  await choose(admin.getByLabel("Round amounts to"), "Whole units (no decimals)");
  await choose(admin.getByLabel("Time zone"), "Asia/Kolkata");
  await choose(admin.getByLabel("Financial year starts in"), "April");
  await admin.getByLabel("Phone country code").fill("91");
  await admin.getByLabel("Tax name").fill("GST");
  await admin.getByLabel("Default tax rate (%)").fill("18");
  await expect(admin.getByRole("switch", { name: "Include tax in Profit & Loss" })).toBeChecked();
  for (const [i, name] of ["CGST", "SGST"].entries()) {
    await admin.getByRole("button", { name: "Add part" }).click();
    await admin.getByLabel("Part", { exact: true }).nth(i).fill(name);
    await admin.getByLabel("Share (%)").nth(i).fill("50");
  }
  await admin.getByRole("button", { name: "Finish setup" }).click();
  await agree(admin, "Are these correct?", "Finish setup");
  await expect(admin).toHaveURL(/dashboard/);
  await expect(admin.getByText("Finish getting started")).toBeVisible();
});

test("the Admin adds a service and two members", async () => {
  await admin.goto("/services");
  await admin.getByRole("button", { name: "Add service" }).first().click();
  const form = admin.getByRole("dialog");
  await form.getByLabel("Code", { exact: true }).fill("WEB");
  await form.getByLabel("Name", { exact: true }).fill("Website build");
  await form.getByLabel("Price before tax").fill("10000");
  await form.getByLabel("Expected days").fill("7");
  await form.getByRole("button", { name: "Add service" }).click();
  await expect(admin.getByRole("cell", { name: "Website build Service" })).toBeVisible();

  await admin.goto("/members");
  for (const [name, email, role] of [["Sunil Rao", "sunil@example.test", "Sales"], ["Omar Khan", "omar@example.test", "Operations"]]) {
    await admin.getByRole("button", { name: "Add member" }).first().click();
    const dialog = admin.getByRole("dialog");
    await dialog.getByLabel("Full name").fill(name);
    await dialog.getByLabel("Email").fill(email);
    await choose(dialog.getByLabel("Role"), new RegExp(`^${role}`));
    await dialog.getByRole("button", { name: "Create account" }).click();
    await expect(dialog.getByText("Account created")).toBeVisible();
    temp[email] = (await dialog.locator("dd").nth(1).textContent())!.trim();
    await dialog.getByRole("button", { name: "Done" }).click();
  }
});

test("each member chooses their own password at the first sign-in", async () => {
  await Promise.all([firstSignIn(sales, "sunil@example.test"), firstSignIn(ops, "omar@example.test")]);
  await expect(sales.getByRole("heading", { name: "Hello, Sunil" })).toBeVisible();
  await expect(ops.getByRole("heading", { name: "Hello, Omar" })).toBeVisible();
});

test("Sales turns a lead into an accepted quotation", async () => {
  await sales.goto("/leads");
  await sales.getByRole("button", { name: "Add lead" }).first().click();
  const form = sales.getByRole("dialog");
  await form.getByLabel("Name", { exact: true }).fill("Lakshmi Foods");
  await form.getByLabel("Phone").fill("98450 12345");
  await choose(form.getByLabel("Source"), "Website");
  await choose(form.getByLabel("Interested in"), "Website build WEB");
  await expect(form.getByLabel("Expected value")).toHaveValue("10000");
  await form.getByRole("button", { name: "Add lead" }).click();
  await expect(sales.getByRole("heading", { name: /Lakshmi Foods/ })).toBeVisible();
  await sales.getByRole("main").getByRole("link", { name: /quotation/i }).first().click();
  await expect(sales.getByLabel("Customer name")).toHaveValue("Lakshmi Foods");
  await sales.getByLabel("Discount").fill("500");
  await expect(valueOf(sales, "Grand total")).toHaveText("₹11,210");
  await sales.getByRole("button", { name: "Save and mark sent" }).click();
  await agree(sales, "Save and mark as sent?", "Mark sent");
  await expect(sales.getByRole("heading", { name: /QT-/ })).toBeVisible();
  await sales.getByRole("button", { name: "Customer accepted" }).click();
  await agree(sales, "Has the customer accepted?", "Mark accepted");
  await expect(sales.getByRole("dialog", { name: "Deal won" })).toContainText("CU-");
  await sales.getByRole("dialog").getByRole("link", { name: "Create sale" }).click();
});

test("Sales creates the sale with its required documents", async () => {
  await expect(sales.getByRole("heading", { name: "New Sale" })).toBeVisible();
  await expect(sales.getByLabel("Quantity")).toHaveValue("1");
  await choose(sales.getByLabel("Payment method"), "UPI");
  await sales.getByLabel("Amount paid now").fill("5000");
  await sales.getByRole("button", { name: "Create sale" }).click();
  await expect(sales.getByRole("main").getByRole("alert")).toContainText("Still needed: Aadhaar Card");
  await attach(sales, "PAN Card", "notes.txt", "text/plain", Buffer.from("hello"));
  await expect(sales.getByText("Choose a PDF, JPG or PNG file.")).toBeVisible();
  for (const d of ["Aadhaar Card", "PAN Card", "Company Incorporation Certificate", "GST Certificate"]) {
    await attach(sales, d, `${d}.pdf`);
    await expect(sales.getByRole("button", { name: `Remove ${d}` })).toBeVisible();
  }
  await sales.getByRole("button", { name: "Create sale" }).click();
  await expect(sales.getByRole("alertdialog")).toContainText("₹6,210"); // still to pay
  await agree(sales, "Create this sale?", "Create sale");
  await expect(sales).toHaveURL(/\/sales\/[0-9a-f-]{36}$/);
  saleUrl = sales.url();
  await expect(valueOf(sales, "Grand total")).toHaveText("₹11,210");
  await expect(valueOf(sales, "CGST")).toHaveText("₹855");
  await expect(valueOf(sales, "Pending")).toHaveText("₹6,210");
});

test("the Admin assigns the job, and only then can Operations see it", async () => {
  await ops.goto("/operations");
  await expect(ops.getByText("Website build")).toHaveCount(0);
  await admin.goto("/operations");
  await choose(admin.getByRole("combobox", { name: /Assign JOB-/ }), "Omar Khan");
  await admin.getByRole("button", { name: "Assign", exact: true }).click();
  await agree(admin, "Assign to Omar Khan?", "Assign job");
  await toast(admin, "Job assigned");
  await ops.reload();
  await ops.getByRole("link", { name: /JOB-/ }).first().click();
  await expect(ops.getByRole("heading", { name: "Website build" })).toBeVisible();
  // Operations works without prices or customer details.
  await expect(ops.getByRole("main")).not.toContainText(/₹|Lakshmi|98450/);
});

test("Operations asks for a correction and Sales answers it", async () => {
  await ops.getByRole("button", { name: "Request correction" }).click();
  await ops.getByLabel("What needs to be corrected?").fill("The PAN card is not readable.");
  await ops.getByRole("dialog").getByRole("button", { name: "Request correction" }).click();
  await toast(ops, "Correction requested");
  await sales.goto("/dashboard");
  await expect(sales.getByText("1 sale waiting for your correction")).toBeVisible();
  await sales.goto(saleUrl);
  await expect(sales.getByText("The PAN card is not readable.").first()).toBeVisible();
  await attach(sales, "Replacement document", "pan-clear.pdf");
  await sales.getByRole("button", { name: "Send to operations" }).click();
  await agree(sales, "Send this document?", "Send");
  await toast(sales, "Sent back to operations");
  await ops.reload();
  await expect(ops.getByText("Under Review").first()).toBeVisible();
  await expect(ops.getByText("pan-clear.pdf").first()).toBeVisible();
});

test("Operations finishes the job", async () => {
  await choose(ops.getByLabel("Status", { exact: true }), "In Progress");
  await ops.getByLabel("Progress (%)").fill("80");
  await ops.getByLabel("Remark").fill("Only the contact page is left.");
  await attach(ops, "Attach a document", "preview.pdf");
  await expect(ops.getByRole("button", { name: "Remove Attach a document" })).toBeVisible();
  await ops.getByRole("button", { name: "Save update" }).click();
  await toast(ops, "Update saved");
  await ops.getByRole("button", { name: "Mark completed" }).click();
  await agree(ops, "Mark this job completed?", "Mark completed");
  await toast(ops, "Job completed");
  await sales.goto(saleUrl);
  await expect(sales.getByRole("main").getByText("Completed").first()).toBeVisible();
  await expect(sales.getByText("preview.pdf")).toBeVisible();
});

test("Sales records the last payment and opens the invoice", async () => {
  await sales.getByRole("button", { name: "Record payment" }).click();
  const dialog = sales.getByRole("dialog");
  await expect(dialog.getByLabel("Amount received")).toHaveValue("6210");
  await choose(dialog.getByLabel("Payment method"), "Cash");
  await dialog.getByRole("button", { name: "Record payment" }).click();
  await agree(sales, "Record this payment?", "Record payment");
  await toast(sales, "Payment recorded");
  await expect(valueOf(sales, "Pending")).toHaveText("₹0");
  await sales.getByRole("link", { name: "Invoice" }).click();
  await expect(sales.getByRole("main")).toContainText("₹11,210");
  await expect(sales.getByRole("main")).toContainText("Lakshmi Foods");
});

test("Profit & Loss counts approved expenses and follows the tax setting", async () => {
  await admin.goto("/expenses");
  await admin.getByRole("button", { name: "Add expense" }).first().click();
  const form = admin.getByRole("dialog");
  await form.getByLabel("Vendor").fill("Skyline Properties");
  await choose(form.getByLabel("Category"), "Office Rent");
  await choose(form.getByLabel("Payment method"), "Netbanking");
  await form.getByLabel("Amount before tax").fill("2000");
  await form.getByLabel("GST rate (%)").fill("18");
  await expect(form.getByText("Total ₹2,360, including ₹360 tax")).toBeVisible();
  await attach(admin, "Receipt", "receipt.pdf");
  await expect(form.getByRole("button", { name: "Remove Receipt" })).toBeVisible();
  await form.getByRole("button", { name: "Add expense" }).click();
  await toast(admin, "Expense added");
  await admin.goto("/profit-loss");
  await expect(admin.getByRole("main")).toContainText("₹11,210");
  await expect(admin.getByRole("main")).toContainText("₹2,360 of expenses are waiting");
  await admin.goto("/expenses");
  await admin.getByRole("button", { name: /Approve EXP-/ }).click();
  await agree(admin, "Approve this expense?", "Approve");
  await toast(admin, "approved");
  await admin.goto("/profit-loss");
  await expect(admin.getByRole("main")).toContainText("₹8,850"); // 11,210 - 2,360
  await admin.goto("/settings");
  await admin.getByRole("switch", { name: "Include tax in Profit & Loss" }).click();
  await admin.getByRole("button", { name: "Save settings" }).click();
  await agree(admin, "Save these changes?", "Save changes");
  await toast(admin, "Settings saved");
  await admin.goto("/profit-loss");
  await expect(admin.getByRole("main")).toContainText("₹7,500"); // 9,500 - 2,000
});

test("the audit log holds the whole story", async () => {
  await admin.goto("/audit");
  for (const action of ["Lead creation", "Quotation status", "Sale creation", "Operation assignment", "Expense approval"]) {
    await admin.goto(`/audit?q=${encodeURIComponent(action)}`);
    await expect(admin.getByRole("cell", { name: action }).first()).toBeVisible();
  }
});

test("a deactivated member is stopped at once", async () => {
  await admin.goto("/members");
  await admin.getByRole("button", { name: "Actions for Omar Khan" }).click();
  await admin.getByRole("menuitem", { name: "Deactivate" }).click();
  await agree(admin, "Deactivate this member?", "Deactivate");
  await expect(admin.getByRole("row", { name: /Omar Khan/ })).toContainText("Inactive");
  await ops.goto("/operations");
  await expect(ops).toHaveURL(/login/);
  await signIn(ops, "omar@example.test", OWN);
  await expect(ops.getByRole("main").getByText("This account is not active").first()).toBeVisible();
});
