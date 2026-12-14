# Theme Check + ShopAudit

Run [Shopify Theme Check](https://shopify.dev/docs/storefronts/themes/tools/theme-check) on your Liquid and JSON source, then run ShopAudit against the rendered preview. A pass in one does not imply a pass in the other.

With Shopify CLI installed, run this in the theme repository:

```bash
shopify theme check --path . --fail-level error
```

From a built ShopAudit checkout, use public URLs for storefronts you own or have permission to check:

```bash
node packages/cli/dist/index.js "$BASELINE_URL" --max-pages 5 --no-browser --output baseline.json
node packages/cli/dist/index.js "$PREVIEW_URL" --max-pages 5 --no-browser --compare baseline.json
node packages/cli/dist/index.js "$PREVIEW_URL" --max-pages 5 --no-browser --fail-on critical
```

Keep page limits and browser options the same when comparing audits. Review changed rules and affected URLs, then verify critical shopper flows manually. Do not send preview credentials in URLs or include private reports in public artifacts. Do not publish a theme just to make an audit runnable.

For automation, put [the ShopAudit GitHub Action](GITHUB_ACTION.md) after an approved public preview is available. Start without a severity gate if you need to establish a baseline first.
