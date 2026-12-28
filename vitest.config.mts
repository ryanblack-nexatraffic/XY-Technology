import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)), "server-only": fileURLToPath(new URL("./tests/helpers/empty.ts", import.meta.url)) } },
  // Database tests share one local Supabase, so files run one after another.
  test: { fileParallelism: false, testTimeout: 20000, hookTimeout: 60000 },
});
