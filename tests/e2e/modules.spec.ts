import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { agree, choose, seeded, state, toast } from "./helpers";

// Each test creates what it changes, so they can all run at the same time.
test.describe("admin", () => {
  test.use({ storageState: state("admin") });

  test("leads: move, find, reassign, and catch duplicates", async ({ page }) => {
    await page.goto("/leads");
    await page.getByRole("button", { name: "Add lead" }).first().click();
    const form = page.getByRole("dialog");
    await form.getByLabel("Name", { exact: true }).fill("Deccan Prints");
    await form.getByLabel("Phone").fill("90000 11111");
    await choose(form.getByLabel("Source"), "Manual");
    await choose(form.getByLabel("Owner"), "Sunil Sales");
    await form.getByRole("button", { name: "Add lead" }).click();
    await expect(page.getByRole("heading", { name: /Deccan Prints/ })).toBeVisible(); // the new lead opens
    await page.goto("/leads");
    await choose(page.getByRole("combobox", { name: "Move Deccan Prints" }), "Contacted");
    await toast(page, "Moved to Contacted");
    await expect(page.getByRole("region", { name: /^Contacted/ })).toContainText("Deccan Prints");

    // The same phone number is caught, and an Admin may still go ahead.
    await page.getByRole("button", { name: "Add lead" }).first().click();
    await form.getByLabel("Name", { exact: true }).fill("Deccan Prints again");
    await form.getByLabel("Phone").fill("+91 90000 11111");
    await choose(form.getByLabel("Source"), "Manual");
    await form.getByRole("button", { name: "Add lead" }).click();
    await expect(form.getByRole("button", { name: "Create anyway" })).toBeVisible();
    await form.getByRole("button", { name: "Back to form" }).click();
    await expect(form.getByLabel("Name", { exact: true })).toHaveValue("Deccan Prints again"); // nothing typed is lost
    await page.keyboard.press("Escape");

    await page.goto("/leads?view=list&q=Deccan");
    await expect(page.getByRole("row")).toHaveCount(2);
    await page.getByRole("link", { name: "Deccan Prints", exact: true }).click();
    await choose(page.getByLabel("Lead owner"), "Sana Sales");
    await page.getByRole("button", { name: "Change owner" }).click();
    await agree(page, "Give this lead to Sana Sales?", "Change owner");
    await toast(page, "Owner changed");
  });

  test("leads: a card can be dragged to another stage", async ({ page }) => {
    await page.goto("/leads", { waitUntil: "networkidle" }); // a drag is not repeated once the page is ready
    await page.getByRole("listitem").filter({ hasText: "Verma Foods" }).dragTo(page.getByRole("region", { name: /^Qualified/ }));
    await toast(page, "Moved to Qualified");
  });

  test("tasks: add, finish, delete", async ({ page }) => {
    await page.goto("/tasks");
    await page.getByRole("button", { name: "Add task" }).first().click();
    await page.getByRole("dialog").getByLabel("Title").fill("Order new visiting cards");
    await page.getByRole("dialog").getByRole("button", { name: "Add task" }).click();
    await page.getByRole("button", { name: "Mark done: Order new visiting cards" }).click();
    await toast(page, "Task completed");
    await page.goto("/tasks?state=Completed");
    await page.getByRole("button", { name: "Delete Order new visiting cards" }).click();
    await agree(page, "Delete this task?", "Delete task");
    await toast(page, "Task deleted");
  });

  test("services: import, edit, filter", async ({ page }) => {
    await page.goto("/services");
    await page.getByRole("button", { name: "Import CSV" }).click();
    await page.getByLabel("CSV file").setInputFiles({ name: "s.csv", mimeType: "text/csv", buffer: Buffer.from('code,name,category,price,gst,sac,expectedDays\nLOGO,"Logo, full set",Design,"7,500",18,998391,4\n') });
    await page.getByRole("dialog").getByRole("button", { name: /^Import/ }).click();
    await agree(page, "Import 1 service?", "Import");
    await expect(page.getByRole("dialog")).toBeHidden();
    await page.goto("/services?q=LOGO");
    await expect(page.getByRole("row", { name: /Logo, full set/ })).toContainText("₹7,500");
    await page.getByRole("button", { name: "Edit Logo, full set" }).click();
    await page.getByRole("dialog").getByLabel("Price before tax").fill("8000");
    await page.getByRole("dialog").getByRole("button", { name: /Save/ }).click();
    await expect(page.getByRole("row", { name: /Logo, full set/ })).toContainText("₹8,000");
  });

  test("schemes: add one and refuse an unsafe link", async ({ page }) => {
    await page.goto("/schemes");
    await page.getByRole("button", { name: "Add scheme" }).first().click();
    const form = page.getByRole("dialog");
    await form.getByLabel("Code").fill("MUDRA");
    await form.getByLabel("Name", { exact: true }).fill("Pradhan Mantri Mudra Yojana");
    await form.getByLabel("Official web page").fill("javascript:alert(1)");
    await form.getByRole("button", { name: "Add scheme" }).click();
    await expect(form).toBeVisible();
    await form.getByLabel("Official web page").fill("https://www.mudra.org.in");
    await form.getByRole("button", { name: "Add scheme" }).click();
    await expect(page.getByRole("heading", { name: "Pradhan Mantri Mudra Yojana" })).toBeVisible();
  });

  test("expenses: add, edit, delete before approval", async ({ page }) => {
    await page.goto("/expenses");
    await page.getByRole("button", { name: "Add expense" }).first().click();
    const form = page.getByRole("dialog");
    await form.getByLabel("Vendor").fill("Paper Mart");
    await choose(form.getByLabel("Category"), "Misc");
    await choose(form.getByLabel("Payment method"), "Cash");
    await form.getByLabel("Amount before tax").fill("450");
    await form.getByRole("button", { name: "Add expense" }).click();
    const row = page.getByRole("row", { name: /Paper Mart/ });
    await expect(row).toContainText("₹450");
    await row.getByRole("button", { name: /^Edit/ }).click();
    await page.getByRole("dialog").getByLabel("Amount before tax").fill("500");
    await page.getByRole("dialog").getByRole("button", { name: /Save/ }).click();
    await expect(row).toContainText("₹500");
    await row.getByRole("button", { name: /^Delete/ }).click();
    await agree(page, "Delete this expense?", "Delete expense");
    await expect(row).toHaveCount(0);
  });

  test("reports: the CSV matches the screen", async ({ page }) => {
    await page.goto("/reports");
    const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Sales CSV" }).click()]);
    const csv = readFileSync(await file.path(), "utf8");
    expect(file.suggestedFilename()).toMatch(/^xy-sales-\d{4}-\d{2}-\d{2}\.csv$/);
    expect(csv).toContain("Sale ID,Date,Sales Member,Service,Grand Total,Payment Status");
    expect(csv.trim().split("\r\n")).toHaveLength(6);
    expect(csv).toContain(`${seeded().s1.code},`);
    await page.goto("/reports?range=custom&from=2020-01-01&to=2020-01-31");
    await expect(page.getByRole("main")).not.toContainText("Website build");
  });

  test("members: edit a target, reset a password, protect yourself", async ({ page, browser }) => {
    await page.goto("/members");
    await page.getByRole("button", { name: "Add member" }).first().click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Full name").fill("Tara Temp");
    await dialog.getByLabel("Email").fill("tara@example.test");
    await dialog.getByRole("button", { name: "Create account" }).click();
    await dialog.getByRole("button", { name: "Done" }).click();
    const menu = page.getByRole("button", { name: "Actions for Tara Temp" });
    await menu.click();
    await page.getByRole("menuitem", { name: "Edit" }).click();
    await dialog.getByLabel("Monthly sales target").fill("50000");
    await dialog.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByRole("row", { name: /Tara Temp/ })).toContainText("₹50,000");
    await menu.click();
    await page.getByRole("menuitem", { name: "Reset password" }).click();
    await agree(page, "Reset this password?", "Reset password");
    await expect(dialog.getByText("New temporary password")).toBeVisible();
    const password = (await dialog.locator("dd").nth(1).textContent())!.trim();
    await dialog.getByRole("button", { name: "Done" }).click();
    const other = await (await browser.newContext({ storageState: { cookies: [], origins: [] } })).newPage();
    await other.goto("/login");
    await other.getByLabel("Email").fill("tara@example.test");
    await other.getByLabel("Password", { exact: true }).fill(password);
    await other.getByRole("button", { name: "Sign in" }).click();
    await expect(other).toHaveURL(/change-password/);
    await other.context().close();
    await menu.click();
    await page.getByRole("menuitem", { name: "Remove" }).click();
    await agree(page, "Remove this member?", "Remove member");
    await expect(page.getByRole("row", { name: /Tara Temp/ })).toHaveCount(0);
    await page.getByRole("button", { name: "Actions for Asha Admin" }).click();
    await expect(page.getByRole("menuitem")).toHaveText(["Edit"]);
  });

  test("alerts and automation: switches are saved", async ({ page }) => {
    await page.goto("/alerts");
    await page.getByRole("switch", { name: "Large expense" }).click();
    await toast(page, "Large expense: off");
    await page.reload();
    await expect(page.getByRole("switch", { name: "Large expense" })).not.toBeChecked();
    await expect(page.getByRole("main").getByText("Skyline Properties")).toHaveCount(0);
    await page.goto("/automation");
    const rule = page.getByRole("switch", { name: "Create a follow-up task for its owner" });
    await rule.click();
    await agree(page, "Turn this rule off?", "Turn off");
    await expect(page.locator("[data-sonner-toast]").first()).toContainText("off");
    await page.reload();
    await expect(rule).not.toBeChecked();
  });

  test("settings: stages and lists change, locked choices do not", async ({ page }) => {
    await page.goto("/settings?tab=stages");
    await page.getByRole("button", { name: "Add stage" }).click();
    await page.getByRole("dialog").getByLabel("Name").fill("Quality check");
    await page.getByRole("dialog").getByRole("button", { name: /Add|Save/ }).click();
    await expect(page.getByRole("button", { name: "Rename Quality check" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Remove Completed" })).toHaveCount(0);
    await page.getByRole("button", { name: "Remove Quality check" }).click();
    await agree(page, /Remove "Quality check"/, "Remove stage");
    await expect(page.getByRole("button", { name: "Rename Quality check" })).toHaveCount(0);
    await page.goto("/settings?tab=lists");
    await page.getByRole("button", { name: "Add to Payment accounts" }).click();
    await page.getByRole("dialog").getByLabel("Name").fill("HDFC current");
    await page.getByRole("dialog").getByRole("button", { name: "Add" }).click();
    await expect(page.getByText("HDFC current")).toBeVisible();
    await page.goto("/settings");
    await choose(page.getByLabel("Currency"), "USD US Dollar");
    await page.getByRole("button", { name: "Save settings" }).click();
    await agree(page, "Save these changes?", "Save changes");
    await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
    await page.reload();
    await expect(page.getByLabel("Currency")).toHaveAttribute("data-value", "INR");
  });

  test("search: the quick search opens a record", async ({ page }) => {
    await page.goto("/dashboard");
    await page.keyboard.press("Control+k");
    await page.getByRole("dialog").getByRole("combobox").or(page.getByRole("dialog").getByRole("textbox")).first().fill("Coastal");
    await page.getByRole("dialog").getByText("Coastal Spices").first().click();
    await expect(page.getByRole("main")).toContainText("Coastal Spices");
    await page.goto("/search?q=98765 43210");
    await expect(page.getByRole("link", { name: "Meera Traders" }).first()).toBeVisible();
  });

  test("operations: the board and filters agree", async ({ page }) => {
    await page.goto("/operations?view=board");
    await expect(page.getByRole("main")).toContainText("Trademark filing");
    await page.goto("/operations?member=none");
    await expect(page.getByRole("row", { name: /JOB-/ })).toHaveCount(2);
  });
});

test.describe("sales", () => {
  test.use({ storageState: state("sales") });
  test("quotations: a draft can be edited and deleted, then a sent one is fixed", async ({ page }) => {
    await page.goto("/quotations/new");
    await page.getByLabel("Customer name").fill("Harbour Cafe");
    await choose(page.getByLabel("Service", { exact: true }), /^SEO plan/);
    await page.getByLabel("Quantity").fill("3");
    await page.getByRole("button", { name: "Save draft" }).click();
    await expect(page.getByRole("heading", { name: /QT-/ })).toBeVisible();
    await expect(page.getByRole("main")).toContainText("₹17,704"); // 15,003 + 2,701 tax
    await page.getByRole("link", { name: "Edit" }).click();
    await page.getByLabel("Quantity").fill("1");
    await page.getByRole("button", { name: "Save draft" }).click();
    await expect(page).toHaveURL(/quotations\/[0-9a-f-]{36}$/);
    await expect(page.getByRole("main")).toContainText("₹5,901");
    await page.getByRole("button", { name: "Delete" }).click();
    await agree(page, "Delete this draft?", "Delete draft");
    await expect(page).toHaveURL(/quotations$/);
    await page.goto(`/quotations/${seeded().quoteId}/edit`);
    await expect(page.getByRole("button", { name: "Save draft" })).toHaveCount(0);
  });
  test("customers: details can be corrected and documents opened", async ({ page }) => {
    await page.goto("/customers");
    await page.getByRole("link", { name: "Anand Pharmacy" }).click();
    await page.getByRole("button", { name: "Edit" }).click();
    await page.getByRole("dialog").getByLabel("Email").fill("care@example.test");
    await page.getByRole("dialog").getByRole("button", { name: /Save/ }).click();
    await expect(page.getByRole("main")).toContainText("care@example.test");
    await expect(page.locator('a[href^="/api/documents/"]').first()).toBeVisible();
  });
  test("a sale above its price cannot be sent", async ({ page }) => {
    await page.goto("/sales/new");
    await page.getByLabel("Service code").fill("web");
    await expect(page.getByLabel("Service", { exact: true })).not.toHaveAttribute("data-value", "");
    await page.getByLabel("Discount").fill("10001");
    await expect(page.getByText("More than the price")).toBeVisible();
    await expect(page.getByRole("button", { name: "Create sale" })).toBeDisabled();
  });
});
