# Getting help with ShopAudit

If this is your first run, [open the example report](README.md#quick-start) first. It doesn't require a live storefront. For setup or strange results see [troubleshooting](docs/TROUBLESHOOTING.md), the [FAQ](docs/FAQ.md), and the [category guide](docs/AUDIT_CATEGORIES.md).

## A finding looks wrong

1. Note the rule ID, status, and affected page type. Compare the original HTML with the browser's rendered page. For a dynamic storefront they may differ.
2. Check the sampled page list, browser state, and whether the evidence came from PageSpeed, local Chromium, or static HTML.
3. If it is reproducible, [search existing issues](https://github.com/allstartowerdefense4-jpg/shopaudit/issues). Add a redacted reproduction to an existing issue or open a new bug report.

Include your OS, Node and pnpm versions, commit, audit options, expected outcome, and actual result. A small synthetic HTML fragment is better than a merchant's live URL. Avoid posting full reports, private tokens, store or customer details, browser profiles, or unredacted logs. If the defect involves sensitive data or a security boundary, use [private security reporting](SECURITY.md) instead.

## Proposals and questions

Describe the merchant problem and one way to verify a proposed fix. For new checks, explain when the rule should not apply. See [contributing](CONTRIBUTING.md) and the [code of conduct](CODE_OF_CONDUCT.md). Community support has no guaranteed response time. ShopAudit is independent of Shopify; account, payment, and order issues belong with the appropriate service provider.
