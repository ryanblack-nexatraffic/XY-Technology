import { expect, test } from "@playwright/test";
import { agree, choose, signIn, state } from "./helpers";

// Our own menus, calendar, field messages and confirmation popup.
test.use({ storageState: state("admin") });

test("select menu: works with the keyboard alone and returns the focus", async ({ page }) => {
  await page.goto("/expenses");
  const status = page.getByRole("search").getByRole("combobox").first(), list = page.getByRole("listbox");
  await status.focus();
  await page.keyboard.press("ArrowDown");
  await expect(list).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(list).toHaveCount(0);
  await expect(status).toBeFocused();
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(list).toHaveCount(0);
  await expect(status).not.toHaveAttribute("data-value", "");
  await expect(page).toHaveURL(/expenses\?/);
  await page.getByRole("button", { name: "Clear" }).click();
  await expect(status).toHaveAttribute("data-value", "");
});

test("select menu: a long list can be searched", async ({ page }) => {
  await page.goto("/settings");
  await page.getByLabel("Time zone").click();
  await page.getByLabel("Search the list").fill("new york");
  await expect(page.getByRole("option")).toHaveText(["America/New York"]);
  await page.getByLabel("Search the list").fill("nowhere at all");
  await expect(page.getByText("Nothing on the list matches.")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByLabel("Time zone")).toHaveAttribute("data-value", "Asia/Kolkata");
});

test("select menu: a new category can be typed", async ({ page }) => {
  await page.goto("/services");
  await page.getByRole("button", { name: "Add service" }).first().click();
  const form = page.getByRole("dialog", { name: "Add service or product" });
  await form.getByLabel("Category").click();
  await page.getByLabel("Search or type a new one").fill("Printing");
  await page.keyboard.press("Enter");
  await expect(form.getByLabel("Category")).toHaveText("Printing");
});

test("messages: missing fields are explained in place, one by one", async ({ page }) => {
  await page.goto("/leads");
  await page.getByRole("button", { name: "Add lead" }).first().click();
  const form = page.getByRole("dialog");
  await form.getByRole("button", { name: "Add lead" }).click();
  await expect(form.getByLabel("Name", { exact: true })).toBeFocused();
  await expect(form.getByText("This field is required.")).toHaveCount(1);
  await expect(form.getByText("Choose an option.")).toHaveCount(1);
  await form.getByLabel("Name", { exact: true }).fill("Not saved");
  await expect(form.getByText("This field is required.")).toHaveCount(0);
  await form.getByRole("button", { name: "Add lead" }).click();
  await expect(form.getByLabel("Source")).toBeFocused();
  await choose(form.getByLabel("Source"), "Manual");
  await expect(form.getByText("Choose an option.")).toHaveCount(0);
  // A stray click outside keeps what was typed.
  await page.mouse.click(5, 5);
  await expect(form.getByLabel("Name", { exact: true })).toHaveValue("Not saved");
});

test("calendar: keyboard, limits and clearing", async ({ page }) => {
  await page.goto("/expenses");
  await page.getByRole("button", { name: "Add expense" }).first().click();
  const date = page.getByRole("dialog", { name: "Add expense" }).getByLabel("Date"), today = (await date.getAttribute("data-value"))!;
  await date.click();
  const calendar = page.getByRole("dialog", { name: "Calendar" });
  await expect(calendar.getByRole("button", { name: "Next month" })).toBeDisabled(); // no expenses in the future
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect(date).toHaveAttribute("data-value", today);
  await date.click();
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Enter");
  const week = new Date(Date.parse(today) - 7 * 864e5).toISOString().slice(0, 10);
  await expect(date).toHaveAttribute("data-value", week);
  await expect(date).toBeFocused();

  await page.goto("/reports?range=custom");
  await page.getByLabel("From").click();
  await calendar.getByRole("button", { name: /choose another month/ }).click();
  await calendar.getByRole("button", { name: "Previous year" }).click();
  await calendar.getByRole("button", { name: "Mar", exact: true }).click();
  await calendar.locator("[data-day$='-03-15']").click();
  await expect(page.getByLabel("From")).toHaveAttribute("data-value", /-03-15$/);
  await page.getByLabel("From").click();
  await calendar.getByRole("button", { name: "Clear" }).click();
  await expect(page.getByLabel("From")).toHaveAttribute("data-value", "");
});

test("confirmation: Cancel and Escape change nothing", async ({ page }) => {
  await page.goto("/leads");
  await page.getByRole("button", { name: "Add lead" }).first().click();
  const form = page.getByRole("dialog"), popup = page.getByRole("alertdialog");
  await form.getByLabel("Name", { exact: true }).fill("Nilgiri Textiles");
  await choose(form.getByLabel("Source"), "Manual");
  await form.getByRole("button", { name: "Add lead" }).click();
  const stage = page.getByLabel("Stage for Nilgiri Textiles");
  await choose(stage, "Won");
  await expect(popup).toContainText("Nilgiri Textiles becomes a customer");
  await popup.getByRole("button", { name: "Cancel" }).click();
  await expect(stage).toBeFocused();
  await expect(stage).toHaveAttribute("data-value", "New Lead");
  await choose(stage, "Lost");
  await page.keyboard.press("Escape");
  await expect(popup).toHaveCount(0);
  await page.reload();
  await expect(stage).toHaveAttribute("data-value", "New Lead");
  await choose(stage, "Lost");
  await agree(page, "Mark this lead as lost?", "Mark lost");
  await expect(stage).toHaveAttribute("data-value", "Lost");
  await choose(stage, "Won");
  await agree(page, "Mark this deal as won?", "Mark won");
  await expect(page.getByRole("dialog", { name: "Deal won" })).toBeVisible();
});

test("settings: a tax name must be a word, and the outer stages cannot move further", async ({ page }) => {
  await page.goto("/settings");
  await page.getByLabel("Tax name").fill("12345678");
  await page.getByRole("button", { name: "Save settings" }).click();
  await agree(page, "Save these changes?", "Save changes");
  await expect(page.getByText("Enter a word such as GST or VAT, not a number.").first()).toBeVisible();
  await page.goto("/settings?tab=stages");
  await expect(page.getByRole("button", { name: /^Move .* up$/ }).first()).toBeDisabled();
  await expect(page.getByRole("button", { name: /^Move .* down$/ }).last()).toBeDisabled();
});

test("account: sign-in messages, and signing out asks first", async ({ browser }) => {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } }), page = await context.newPage();
  await page.goto("/login");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("This field is required.")).toHaveCount(2);
  await page.getByLabel("Email").fill("not-an-email");
  await page.getByLabel("Password", { exact: true }).fill("x");
  await page.getByRole("button", { name: "Show password" }).click();
  await expect(page.getByLabel("Password", { exact: true })).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Enter a valid email address.")).toBeVisible();

  await signIn(page, "sales2@example.test");
  await page.getByRole("button", { name: "Your account" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("button", { name: "Your account" })).toBeFocused();
  await page.getByRole("button", { name: "Your account" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await agree(page, "Sign out?", "Sign out");
  await expect(page).toHaveURL(/login/);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/login/);
  await context.close();
});

test("an address with a wrong value shows the page, not an error", async ({ browser }) => {
  const context = await browser.newContext({ storageState: state("admin") });
  const paths = ["sales?owner=abc&page=99", "quotations?owner=abc&status=zz", "customers?owner=abc", "leads?owner=abc&view=list", "tasks?member=abc&state=zz", "operations?member=abc&stage=zz", "audit?member=abc", "services?sort=drop", "reports?range=custom&from=2026-99-99"];
  for (const path of paths) {
    const response = await context.request.get(`/${path}`);
    expect(response.status(), path).toBe(200);
    const page = await context.newPage();
    await page.goto(`/${path}`);
    await expect(page.locator("main h1"), path).not.toHaveText(/could not/);
    await page.close();
  }
  await context.close();
});
