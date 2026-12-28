import { mkdirSync, writeFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { scenario } from "../helpers/scenario";
import { db } from "../helpers/stack";
import { signIn, state, STATE } from "./helpers";

test("prepare a company in the middle of a normal week", async ({ browser }) => {
  test.setTimeout(120_000);
  const { s1, s2, s3, s4, quoteId } = await scenario();
  const doc = (await db.query("select id from public.documents where sale_id = $1 limit 1", [s4.id])).rows[0].id;
  mkdirSync(STATE, { recursive: true });
  writeFileSync(`${STATE}/ids.json`, JSON.stringify({ s1, s2, s3, s4, quoteId, doc }));
  await Promise.all(([["admin", "admin"], ["sales", "sales1"], ["sales2", "sales2"], ["ops", "ops1"], ["ops2", "ops2"]] as const).map(async ([role, name]) => {
    const context = await browser.newContext(), page = await context.newPage();
    await signIn(page, `${name}@example.test`);
    await expect(page).toHaveURL(/dashboard/);
    await context.storageState({ path: state(role) });
    await context.close();
  }));
});
