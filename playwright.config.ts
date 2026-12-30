import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.E2E_PORT ?? 3100), url = `http://127.0.0.1:${port}`;
// The app under test talks to the local Supabase and to a local stand-in for OpenAI. Nothing leaves this machine.
const env = {
  SUPABASE_URL: process.env.TEST_SUPABASE_URL ?? "http://127.0.0.1:54321",
  SUPABASE_PUBLISHABLE_KEY: process.env.TEST_SUPABASE_PUBLISHABLE_KEY ?? "",
  SUPABASE_SECRET_KEY: process.env.TEST_SUPABASE_SECRET_KEY ?? "",
  OPENAI_API_KEY: "test-key", OPENAI_BASE_URL: "http://127.0.0.1:3199/v1", ALLOW_HTTP_COOKIES: "1",
};

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 30_000,
  expect: { timeout: 10_000 },
  workers: 4,
  fullyParallel: true,
  reporter: [["list"]],
  use: { ...devices["Desktop Chrome"], baseURL: url, trace: "retain-on-failure", locale: "en-GB" },
  webServer: [
    { command: "node tests/helpers/openai-stub.mjs", url: "http://127.0.0.1:3199", reuseExistingServer: !process.env.CI },
    { command: `npx next start -p ${port}`, url: `${url}/login`, env, reuseExistingServer: !process.env.CI },
  ],
  // The journey starts from an empty database. The rest shares one seeded company, so it runs after.
  projects: [
    { name: "journey", testMatch: "journey.spec.ts" },
    { name: "seed", testMatch: "seed.setup.ts", dependencies: ["journey"] },
    { name: "app", testMatch: ["access.spec.ts", "controls.spec.ts", "modules.spec.ts", "assistant.spec.ts", "responsive.spec.ts"], dependencies: ["seed"] },
  ],
});
