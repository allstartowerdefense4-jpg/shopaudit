# Frequently asked questions

### Can I try it without sending a store URL?

Yes. Choose **Open example report** on the landing page. The example is illustrative, not an audit of a real merchant. The [sample JSON](../examples/sample-report.json) shows the shape of an example report. Keep actual audit results private unless you have permission to share them.

### Do I need access to Shopify Admin?

No. ShopAudit checks public storefront output. It doesn't install a Shopify app, read orders, change theme files, or confirm how a supplier fulfills variants. To check Liquid source, pair it with [Theme Check](THEME_CHECK.md).

### Is a score of 100 an all-clear?

No. It means the **evaluated** rules earned full credit, subject to rounding. Look at coverage, unknowns, skipped pages, and manual checks first. See [scoring](SCORING.md). Neither accessibility compliance nor rankings can be proven from a crawl.

### Why do two reports differ even without a theme change?

The sampled product set, region, banner state, third-party resources, available measurements, or rule set may differ. Compare like-for-like pages and categories, use the same browser setting and scoring version, and review the evidence before calling a change a regression. A new failure can mean a previously unknown check finally ran.

### Does disabling Chromium make an audit offline?

No. The HTTP crawler still contacts the target and may check assets. A configured PageSpeed key can enable a separate Google request. Use the built-in example or fixture-based tests for a review without a live crawl.

### Can I scan a password-protected preview or a local theme?

Not through the public URL crawler. Don't include a password or access token in a URL. Use a controlled fixture or static theme checks until an authorized public preview exists.

### How do I share or move an audit?

Use JSON for import, backup, or comparisons. A CSV, PDF, HTML, or Markdown file is for reading or follow-up work, not an import. The dashboard saves local data per browser and origin; it does not sync devices. Review exported URLs and evidence before sharing.

### Can I offer it as a public audit service?

The dashboard is intended for local or trusted use. A public URL field can cause server-side network requests and resource consumption. Authentication, quotas, network isolation, and operational controls are separate deployment responsibilities. Read [deployment](DEPLOYMENT.md) and [security](../SECURITY.md).

### Where do I suggest a check?

Read the [category guide](AUDIT_CATEGORIES.md), then [report a missing check](../SUPPORT.md) with a small reproducible example and the exact condition that should trigger it.
