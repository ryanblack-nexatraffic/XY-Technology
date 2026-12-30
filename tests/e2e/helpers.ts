import { readFileSync } from "node:fs";
import { expect, type Locator, type Page } from "@playwright/test";
import { PASSWORD, PDF } from "../helpers/stack";

export const STATE = "tests/.state";
export const state = (role: "admin" | "sales" | "sales2" | "ops" | "ops2") => `${STATE}/${role}.json`;
export const seeded = () => JSON.parse(readFileSync(`${STATE}/ids.json`, "utf8")) as Record<"s1" | "s2" | "s3" | "s4", { id: string; code: string; job_id: string }> & { quoteId: string; doc: string };

export async function signIn(page: Page, email: string, password = PASSWORD) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}
export const toast = (page: Page, text: string | RegExp) => expect(page.locator("[data-sonner-toast]").filter({ hasText: text }).first()).toBeVisible();
export const attach = async (page: Page, label: string, name = "scan.pdf", type = "application/pdf", buffer = PDF) => {
  await page.getByLabel(`Choose file for ${label}`).setInputFiles({ name, mimeType: type, buffer });
};
/** The value printed beside a label in a list of label and value pairs. */
export const valueOf = (page: Page, label: string | RegExp) => page.locator("dl div").filter({ has: page.locator("dt", { hasText: label }) }).locator("dd").first();
/** Opens one of our select menus and picks an option by its visible name. */
export async function choose(control: Locator, option: string | RegExp) {
  await control.click();
  const list = control.page().getByRole("listbox");
  await list.getByRole("option", typeof option === "string" ? { name: option, exact: true } : { name: option }).click();
  await expect(list).toHaveCount(0);
}
/** Reads the question, then goes ahead. */
export async function agree(page: Page, title: string | RegExp, button: string) {
  const popup = page.getByRole("alertdialog", { name: title });
  await expect(popup).toBeVisible();
  await popup.getByRole("button", { name: button, exact: true }).click();
}
