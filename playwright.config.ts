import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./apps/web/e2e",
  timeout: 30_000,
  reporter: "list",
  outputDir: "test-results",
  use: { baseURL: "http://127.0.0.1:3187", browserName: "chromium" },
  webServer: {
    command:
      process.env.SHOPAUDIT_E2E_DEV === "1"
        ? "pnpm --filter @shopaudit/web dev --port 3187"
        : "pnpm --filter @shopaudit/web start --port 3187",
    url: "http://127.0.0.1:3187/api/health",
    timeout: 45_000,
    reuseExistingServer: false,
  },
});
