# Adding an audit rule

A rule turns existing evidence into a finding. Keep network access in the crawler and measurement layers, not in rules. Start with the merchant problem, when the check applies, and the smallest example that separates a real failure from a false positive.

## A private rule for one storefront

A merchant may require a specific suffix on every product title. That's a house style, **not** a universal SEO requirement. The following example belongs in a trusted local integration with a workspace dependency on `@shopaudit/core`, not in the built-in registry.

```ts
import { runStoreAudit, runRule, type AuditRule, type AuditContext } from "@shopaudit/core";

export const titleStyle: AuditRule = {
  id: "house-product-title-suffix",
  name: "Product title suffix",
  category: "seo",
  assessment: "recommendation",
  severity: "low",
  difficulty: "easy",
  description: "Checks this store's chosen suffix on product document titles.",
  whyItMatters: "The store wants a consistent label in browser tabs.",
  recommendation: "Use the house suffix once on each product page.",
  fixSteps: ["Check the rendered title.", "Adjust the product title template."],
  shopifyFixSteps: ["Review the page_title expression in layout/theme.liquid."],
  docsUrl: "https://shopify.dev/docs/api/liquid/objects/page_title",
  evaluate({ pages }) {
    const usable = pages.filter((p) => p.statusCode === 200 && p.htmlBytes > 0);
    if (!usable.length) {
      return {
        status: "unknown",
        summary: "No usable page source.",
        unknownReason: "No successful non-empty HTML in the sample.",
      };
    }
    const products = usable.filter((p) => p.pageType === "product");
    if (!products.length) {
      return { status: "not_applicable", summary: "No products in this sample." };
    }
    const evidence = products
      .filter((p) => !p.title?.endsWith(" | Example"))
      .map((p) => ({
        url: p.finalUrl,
        selector: "head > title",
        detail: "Product title is missing the house suffix.",
      }));
    return {
      status: evidence.length ? "fail" : "pass",
      summary: evidence.length ? "Review product title suffixes." : "Product suffixes match.",
      checkedCount: products.length,
      passedCount: products.length - evidence.length,
      failedCount: evidence.length,
      evidence,
    };
  },
};

export const evaluateFixture = (context: AuditContext) => runRule(context, titleStyle);
export const reviewStore = (url: string) =>
  runStoreAudit(url, { mode: "quick", useBrowser: false, customRules: [titleStyle] });
```

`customRules` augments the built-ins for one run. Supply only trusted code: these functions execute in your Node.js process and are not sandboxed. There is no custom-code HTTP endpoint. The category filter also applies to custom rules. Use `runRule(context, rule)` for a single evaluation or `runAllRules(context, rules)` for a chosen set. An `AuditContext` contains parsed evidence, not a serialized report.

## A built-in contribution

1. Check the [registry](../packages/core/src/rules/index.ts) for overlap. Choose a stable, unique ID matching `^[a-z][a-z0-9-]{1,79}$`. IDs are also how comparisons match findings between versions.
2. Describe what can be measured, why it matters, how to fix it in Shopify, and where to verify the recommendation. Select `confirmed`, `recommendation`, or `heuristic`. If a human must review a judgment, say so. Never include secrets, raw page source, or entire exception messages as evidence.
3. Use [pageRule](../packages/core/src/rules/pageRule.ts) for a per-page check. Its `check` callback returns `undefined` for a pass, a nonempty evidence string for a failure, `null` for an out-of-scope page, or `UNMEASURED` for unavailable evidence. For cross-page logic, implement [AuditRule](../packages/core/src/rules/types.ts) directly.
4. Register the rule once in an existing category array or add the array to `ALL_AUDIT_RULES`. New signals must be bounded and tested in the relevant parser or measurement layer. Don't fetch arbitrary links from rule code.
5. Add fixture-based Vitest cases. [Passive rule tests](../packages/core/tests/passive-rules.test.ts) show how to use parsed HTML without live requests. Explain the new check in the [category guide](AUDIT_CATEGORIES.md).

## What to test

For the suffix example, cover a matching product, a missing or incorrect title, an empty crawl, a collection-only sample, and a mixed sample with one good and one bad product. Assert the affected URL, counts, and a pass ratio of 0.5 for that mixed case. Count one page once, even when it has several matching elements. Return a clear `unknownReason` for missing evidence; a non-applicable result must not earn points.

Run `pnpm build`, `pnpm exec vitest run packages/core/tests`, `pnpm typecheck`, and `pnpm lint`. Before submitting, verify [scoring and coverage](SCORING.md), the report evidence, and [contribution requirements](../CONTRIBUTING.md).
