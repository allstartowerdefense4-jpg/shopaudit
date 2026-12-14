# Adding a New Audit Rule

ShopAudit's rules live in `packages/core/src/rules/` grouped by category (`seo.ts`, `performance.ts`, `shopify.ts`, `accessibility.ts`). You can add a new rule without modifying the crawler, CLI, or web UI.

## 1. Implement the `AuditRule` Interface

```ts
import type { AuditRule } from "./types.js";

export const myRule: AuditRule = {
  id: "shopify-custom-favicon-example",
  name: "Storefront Favicon Presence",
  category: "shopify",
  description: "Checks that the storefront declares a favicon link in <head>.",
  severity: "low",
  difficulty: "easy",
  whyItMatters: "Favicons improve brand recognition in browser tabs, bookmarks, and mobile search snippets.",
  recommendation: "Upload a square 32x32 or 48x48 PNG/ICO favicon in your Shopify theme settings.",
  fixSteps: ["Add <link rel=\"icon\" href=\"...\"> inside <head>."],
  shopifyFixSteps: ["Go to Online Store → Themes → Customize → Theme settings → Favicon."],
  docsUrl: "https://help.shopify.com/en/manual/online-store/themes/theme-structure/theme-settings",
  evaluate(ctx) {
    const home = ctx.pages[0];
    if (!home) {
      return {
        status: "unknown",
        summary: "No homepage HTML available.",
        unknownReason: "Crawl returned zero pages.",
      };
    }
    const hasFavicon = /<link[^>]+rel=["'][^"']*icon/i.test(home.html);
    return hasFavicon
      ? { status: "pass", checkedCount: 1, passedCount: 1, failedCount: 0, summary: "Favicon link detected." }
      : {
          status: "fail",
          checkedCount: 1,
          passedCount: 0,
          failedCount: 1,
          summary: "No favicon <link> detected on homepage.",
          evidence: [{ url: home.finalUrl, detail: "Missing <link rel=\"icon\"> in <head>." }],
        };
  },
};
```

## 2. Register the Rule & Add Tests

1. Add the rule to the exported array in its category file (or import it into `packages/core/src/rules/index.ts`).
2. Add Vitest test cases in `packages/core/tests/rules.test.ts` covering `pass`, `fail`, and `unknown` states.
3. Run `pnpm test && pnpm typecheck && pnpm lint`.
