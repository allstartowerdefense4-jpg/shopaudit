# @shopaudit/core

Node.js auditing library for public storefronts. This is part of the [ShopAudit workspace](https://github.com/allstartowerdefense4-jpg/shopaudit), not a browser component. Build the workspace before importing the package.

```js
import { runStoreAudit, exportReportToMarkdown } from "@shopaudit/core";

export async function getReview(url, signal) {
  const report = await runStoreAudit(url, {
    mode: "quick",
    useBrowser: false,
    signal,
  });
  return exportReportToMarkdown(report);
}
```

Audit only stores you own or have permission to inspect. The crawler makes network requests even with browser checks disabled. A configured PageSpeed key sends the URL to Google. Treat reports as potentially sensitive and keep untrusted users away from the network runner.

Use `@shopaudit/core/reports` for JSON, CSV, Markdown, and HTML formatting without importing the crawler. PDF generation and auditing require Node.js. See the [API guide](https://github.com/allstartowerdefense4-jpg/shopaudit/blob/main/docs/API.md) for options, errors, and limitations.

License: MIT.
