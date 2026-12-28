import { expect, request, test } from "@playwright/test";
import { seeded, signIn, state } from "./helpers";

test.describe("signed out", () => {
  test("every page asks for a sign-in and APIs answer 401", async ({ page, request: api }) => {
    for (const p of ["/", "/dashboard", "/sales", "/settings", "/members", "/setup", "/change-password"]) { await page.goto(p); await expect(page).toHaveURL(/\/login/); }
    for (const p of ["/api/search?q=a", "/api/notifications", "/api/export/sales"]) expect((await api.get(p, { maxRedirects: 0 })).status()).toBe(401);
    expect((await api.post("/api/assistant", { data: {} })).status()).toBe(401);
  });
  test("a wrong password gives nothing away", async ({ page }) => {
    for (const email of ["admin@example.test", "nobody@example.test"]) { await signIn(page, email, "wrong-password-1"); await expect(page.locator("form").getByRole("alert")).toHaveText("The email or password is not correct."); }
  });
  test("security headers are set and no key reaches the browser", async ({ page }) => {
    const scripts: string[] = [];
    page.on("response", async (r) => { if (r.url().includes("/_next/static/") && r.url().includes(".js")) scripts.push(await r.text().catch(() => "")); });
    const response = (await page.goto("/login", { waitUntil: "networkidle" }))!;
    const h = response.headers();
    expect(h["content-security-policy"]).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic'/);
    expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["x-frame-options"]).toBe("DENY");
    expect(h["strict-transport-security"]).toBeTruthy();
    expect(h["x-powered-by"]).toBeUndefined();
    expect(scripts.length).toBeGreaterThan(3);
    const all = scripts.join("") + (await response.text());
    for (const secret of [process.env.TEST_SUPABASE_SECRET_KEY!, process.env.TEST_SUPABASE_PUBLISHABLE_KEY!, "test-key"]) expect(all).not.toContain(secret);
  });
});

test.describe("sales", () => {
  test.use({ storageState: state("sales") });
  test("the session cookie is out of reach of scripts", async ({ page, context }) => {
    await page.goto("/dashboard");
    const auth = (await context.cookies()).filter((c) => c.name.includes("auth-token"));
    expect(auth.length).toBeGreaterThan(0);
    for (const c of auth) { expect(c.httpOnly).toBe(true); expect(c.sameSite).toBe("Lax"); }
    expect(await page.evaluate(() => document.cookie)).not.toContain("auth-token");
  });
  test("Admin pages do not exist for Sales", async ({ page }) => {
    for (const p of ["services", "schemes", "expenses", "profit-loss", "reports", "members", "alerts", "automation", "audit", "settings"]) {
      await page.goto(`/${p}`);
      await expect(page.getByRole("heading", { name: /could not find that page/ }), p).toBeVisible();
    }
    await page.goto("/operations"); // Sales follows the work on its own sales instead
    await expect(page).toHaveURL(/\/sales$/);
  });
  test("another seller's sale, invoice, job and file stay closed", async ({ page }) => {
    const { s4, s1, doc } = seeded();
    for (const p of [`/sales/${s4.id}`, `/sales/${s4.id}/invoice`, `/operations/${s4.job_id}`]) { await page.goto(p); await expect(page.getByRole("heading", { name: /could not find that page/ }), p).toBeVisible(); }
    expect((await page.request.get(`/api/documents/${doc}`, { maxRedirects: 0 })).status()).toBe(404);
    expect((await page.request.get("/api/export/sales", { maxRedirects: 0 })).status()).toBe(404);
    await page.goto("/sales");
    await expect(page.getByText("Rao Motors")).toHaveCount(0);
    await expect(page.getByRole("link", { name: s1.code })).toBeVisible();
    expect(await (await page.request.get("/api/search?q=Rao")).text()).not.toContain("Rao Motors");
  });
});

test.describe("operations", () => {
  test.use({ storageState: state("ops") });
  test("only assigned work is open, without money or customer details", async ({ page }) => {
    const { s1, s3 } = seeded();
    for (const p of ["leads", "customers", "quotations", "tasks", "sales", `sales/${s1.id}`, "assistant", "expenses", "members", `operations/${s3.job_id}`]) { await page.goto(`/${p}`); await expect(page.getByRole("heading", { name: /could not find that page/ }), p).toBeVisible(); }
    await page.goto(`/operations/${s1.job_id}`);
    await expect(page.getByRole("heading", { name: "Website build" })).toBeVisible();
    await expect(page.locator("body")).not.toContainText(/₹|Meera|98765/);
    expect(await page.content()).not.toMatch(/Meera Traders|98765|11800/);
    const found = await (await page.request.get("/api/search?q=Meera")).text();
    expect(found).not.toContain("Meera");
    expect((await page.request.post("/api/assistant", { data: { messages: [{ role: "user", content: "Show pending payments" }] } })).status()).toBe(403);
  });
  test("assigned documents open through a short-lived link", async ({ page }) => {
    await page.goto(`/operations/${seeded().s1.job_id}`);
    const link = page.locator('a[href^="/api/documents/"]').first();
    const r = await page.request.get((await link.getAttribute("href"))!, { maxRedirects: 0 });
    expect(r.status()).toBe(307);
    const file = await (await request.newContext()).get(r.headers().location);
    expect(file.status()).toBe(200);
    expect((await file.body()).subarray(0, 5).toString()).toBe("%PDF-");
  });
});

test.describe("admin", () => {
  test.use({ storageState: state("admin") });
  test("a page from another website cannot use the assistant", async ({ page }) => {
    const r = await page.request.post("/api/assistant", { headers: { "sec-fetch-site": "cross-site" }, data: { messages: [{ role: "user", content: "Show pending payments" }] } });
    expect(r.status()).toBe(403);
  });
  test("text typed by people is never run as code", async ({ page }) => {
    let ran = false; page.on("dialog", (d) => { ran = true; void d.dismiss(); });
    await page.goto(`/search?q=${encodeURIComponent('"><img src=x onerror=alert(1)>')}`);
    await expect(page.getByRole("main").getByRole("searchbox").or(page.getByRole("main").getByRole("textbox")).first()).toHaveValue(/onerror/);
    expect(ran).toBe(false);
    expect(await page.locator('main img[src="x"]').count()).toBe(0);
  });
  test("a bad address shows a helpful page", async ({ page }) => {
    for (const p of ["/sales/not-an-id", "/nothing-here", "/leads/00000000-0000-4000-8000-000000000000"]) { await page.goto(p); await expect(page.getByRole("heading", { name: /could not find that page/ }), p).toBeVisible(); }
  });
});
