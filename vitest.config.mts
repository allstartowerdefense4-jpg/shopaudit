import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "apps/web/src"),
      "@shopaudit/core/reports": path.resolve(
        import.meta.dirname,
        "packages/core/src/exporters/index.ts",
      ),
      "@shopaudit/shared/scoring": path.resolve(
        import.meta.dirname,
        "packages/shared/src/scoring.ts",
      ),
      "@shopaudit/shared": path.resolve(import.meta.dirname, "packages/shared/src/index.ts"),
      "@shopaudit/core": path.resolve(import.meta.dirname, "packages/core/src/index.ts"),
    },
  },
  test: {
    include: ["packages/*/tests/**/*.test.ts", "apps/*/tests/**/*.test.ts"],
    environment: "node",
    testTimeout: 15000,
    coverage: {
      provider: "v8",
      include: ["packages/{core,shared,cli}/src/**/*.ts", "apps/web/src/**/*.{ts,tsx}"],
      reporter: ["text", "json-summary"],
    },
  },
});
