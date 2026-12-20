# Which part of the store needs work?

Pick a finding, open the reported page, and compare the evidence with what a shopper actually sees. A shared theme section can generate the same problem on many pages. Fix the shared source once, then rerun with the same sample settings. Don't edit every product just because multiple URLs appear.

**How to read the labels:** a confirmed observation describes something measured in the sample. A recommendation checks a preferred practice. A heuristic infers a possible issue and needs human review. None of these alone proves lost sales, a ranking penalty, or a legal violation. See [scoring and coverage](SCORING.md) for the four rule outcomes.

## SEO

**Question:** can crawlers and people identify the right page?

- **Discovery:** inspect robots and sitemap availability, internal links, broken destinations, and in-page jump targets. A URL with no incoming link in a sample isn't necessarily an orphan across the entire store.
- **Indexing:** compare canonical links, robots directives, language alternates, and sitemap membership. Confirm the intended page first. Non-indexed filters or a canonical pointing to the parent product can be deliberate.
- **Presentation:** look at titles, descriptions, headings, Open Graph and X metadata, and JSON-LD. These describe the source document. They don't guarantee how a search engine or social platform will render a result.

**Example:** two conflicting canonical tags often point to two owners of the same markup. Inspect the page source, find which head snippet or app emits each tag, and keep the intended destination in one place. Recheck a product, a collection, and any localized variants. Don't remove an app solely because its script appears in a report.

[Metadata rules](../packages/core/src/rules/seo.ts) · [Discovery and structured data](../packages/core/src/rules/discovery.ts) · [Shared storefront metadata](../packages/core/src/rules/storefrontMetadata.ts)

## Shopify

**Question:** do the public product and collection pages provide coherent information?

- Look for product names, gallery markup and text alternatives, product or group JSON-LD, offers, availability, prices, currencies, and variant-form hints. Compare available markup with the selected market. On a product landing URL with a variant parameter, compare the requested ID with the initial add-to-cart form when it shows one unambiguous selection. Unknown means the static evidence wasn't enough. This doesn't test JavaScript, cart behavior, or fulfillment.
- Review collection introductions, navigation, support and policy links, language targeting, and responsive image hints. The policy check distinguishes a working destination, a confirmed broken link, and a link that wasn't verified in the sample. If one link is broken but an alternative has not been verified, the policy type needs manual review rather than being marked broken. A link that redirects to the homepage or another unrecognized destination needs manual review even if it returns HTTP 200. A redirect to a recognizable route for the same policy can still pass. The check does not assess the policy's wording or legal compliance.
- Treat platform detection as evidence, not identity verification. A headless shop may omit familiar Shopify signals. If no relevant product page was sampled, investigate coverage rather than interpreting an empty product list as a pass.

**Example:** if displayed and structured product names disagree, inspect the product record, product template, and app-generated structured data. Make one test-copy change at a time. Verify the selected variant and compare the source again before publishing a theme change.

[Shopify checks](../packages/core/src/rules/shopify.ts) · [Catalog and navigation checks](../packages/core/src/rules/catalog.ts)

## Performance

**Question:** which assets or templates deserve measurement first?

- Static checks inspect image format and size signals, missing dimensions, loading hints, document weight, blocking resources, scripts, and selected response headers. An unreported byte count is not a zero-byte transfer. The server may omit the header or serve a different image to a browser.
- A local Playwright run records browser observations on selected pages. Resource totals can represent only measured transfers. Missing or cached resources and restricted cross-origin timing affect coverage. A third-party host alone doesn't identify an installed app or prove it caused a slow page.
- Optional PageSpeed Insights provides mobile lab results and, if available, separate real-user field percentiles with page or origin scope. Local LCP (largest contentful paint), CLS (layout shifts), and TTFB (server response timing) are not a field Core Web Vitals assessment. The audit doesn't infer interaction latency from an idle page load.

**Example:** if a high-priority hero image is lazy-loaded, confirm which image is actually above the fold on mobile. Adjust just the relevant theme section, leave below-the-fold images lazy, then repeat under similar conditions. Check layout shifts as well as loading time.

[Performance checks](../packages/core/src/rules/performance.ts) · [Review budgets](../packages/core/src/rules/budgets.ts) · [PageSpeed integration](../packages/core/src/integrations/pagespeed.ts)

## Accessibility

**Question:** can people understand the page and operate its controls?

- Source checks look for names, labels, text alternatives, language, landmarks, IDs, ARIA references, table headings, and zoom restrictions. JavaScript can change the rendered accessibility tree. An empty alt value can be appropriate for a decorative image.
- Optional axe checks run in Chromium. Review incomplete results manually. An automated pass on a sampled page is not a WCAG certification.
- Verify meaningful image descriptions, focus visibility and order, keyboard navigation, and announcements with assistive technology. Test the cart and variant controls manually in a safe preview without completing a purchase.

**Example:** if a quantity button lacks a name, inspect the rendered accessibility tree, not just the icon. Add a translated label describing the action and product. Verify it with a screen reader and check both increasing and decreasing quantity.

[Accessibility checks](../packages/core/src/rules/accessibility.ts) · [HTML semantics](../packages/core/src/rules/semantics.ts) · [Manual checklist](../packages/core/src/rules/index.ts)

For a precise list of registered checks, see the [rule registry](../packages/core/src/rules/index.ts). To report a false positive, follow [support](../SUPPORT.md).
