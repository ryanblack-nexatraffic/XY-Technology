import { expect, test } from "@playwright/test";
import { state } from "./helpers";

const PAGES = ["dashboard", "search?q=a", "leads", "leads?view=list", "customers", "quotations", "quotations/new", "tasks", "sales", "operations", "operations?view=board", "services", "schemes", "expenses", "profit-loss", "reports", "members", "alerts", "automation", "audit", "settings", "settings?tab=stages", "settings?tab=lists", "settings?tab=documents", "assistant"];

for (const [name, viewport, colorScheme] of [["phone", { width: 360, height: 740 }, "dark"], ["tablet", { width: 820, height: 1100 }, "light"], ["desktop", { width: 1280, height: 800 }, "dark"]] as const)
  test(`${name}: every page fits and has no errors`, async ({ browser }) => {
    test.setTimeout(120_000);
    const context = await browser.newContext({ viewport, colorScheme, storageState: state("admin") }), page = await context.newPage();
    const errors: string[] = [];
    page.on("console", (m) => m.type() === "error" && errors.push(`${page.url()} ${m.text()}`)); page.on("pageerror", (e) => errors.push(`${page.url()} ${e.message}`));
    for (const p of PAGES) {
      await page.goto(`/${p}`);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), p).toBeLessThanOrEqual(0);
      // Only our own menus and calendar, never the browser's.
      expect(await page.locator("select, datalist, input[type=date], input[type=checkbox]:not([aria-hidden=true])").count(), p).toBe(0);
      // Every control needs a name that a screen reader can say.
      expect(await page.evaluate(() => [...document.querySelectorAll("button, a[href], input:not([type=hidden]):not([hidden]):not([aria-hidden=true]), select, textarea")].filter((e) => {
        const el = e as HTMLInputElement;
        return !(el.getAttribute("aria-label") || el.getAttribute("aria-labelledby") || el.labels?.length || el.textContent?.trim());
      }).map((e) => e.outerHTML.slice(0, 120))), p).toEqual([]);
    }
    expect(errors).toEqual([]);
    await context.close();
  });

test.describe("phone menu", () => {
  test.use({ storageState: state("sales"), viewport: { width: 390, height: 844 } });
  test("opens, moves to a page and closes", async ({ page }) => {
    await page.goto("/dashboard");
    await page.getByRole("button", { name: "Open menu" }).click();
    await page.getByRole("dialog").getByRole("link", { name: "My Leads" }).click();
    await expect(page).toHaveURL(/leads/);
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
});
