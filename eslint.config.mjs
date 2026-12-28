import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  // StatusMark is copied unchanged from React Bits.
  globalIgnores([".next/**", "out/**", "next-env.d.ts", "src/components/bits/**", "playwright-report/**", "test-results/**"]),
]);
