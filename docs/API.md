# Library and HTTP API

Build the workspace with `pnpm build`. The [CLI](CLI.md) and [web app](../apps/web) are workspace consumers; the private repository root does not declare direct dependencies on the library packages. Run the following example inside `packages/cli`, not from an unrelated Node project.

## Node.js and TypeScript

```ts
import {
  runStoreAudit,
  exportReportToJson,
  exportReportToCsv,
  exportReportToHtml,
  exportReportToMarkdown,
  exportReportToPdf,
  type CoreAuditOptions,
} from "@shopaudit/core";
import { compareReports, type AuditReport } from "@shopaudit/shared";

export async function audit(url: string, baseline?: AuditReport) {
  const options: CoreAuditOptions = {
    mode: "quick",
    maxPages: 3,
    useBrowser: false,
    signal: AbortSignal.timeout(60_000),
    onProgress(event) {
      console.error(event.stage, event.message);
    },
  };

  const report = await runStoreAudit(url, options);
  return {
    report,
    comparison: baseline ? compareReports(baseline, report) : undefined,
    json: exportReportToJson(report),
    csv: exportReportToCsv(report),
    markdown: exportReportToMarkdown(report),
    html: exportReportToHtml(report),
    pdf: await exportReportToPdf(report),
  };
}
```

Generate only the formats you need. The four text exporters are also available from `@shopaudit/core/reports` without importing the crawler or PDF runtime. Pass the full report to exporters and comparisons, not the HTTP wrapper. A report's `version` identifies its data format; `score.methodologyVersion` identifies the scoring method.

### Options

| Option             | Behavior                                                                                                                                  |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `mode`             | `quick` samples up to 5 pages, `standard` up to 25, `deep` up to 100. Deep requires `authorized: true` and actual permission.             |
| `maxPages`         | Positive integer. The library caps it at the mode limit. With no mode, the library defaults to 12 pages and caps at 30 for compatibility. |
| `maxConcurrency`   | Positive integer for concurrent HTTP crawl work. Defaults to 3 and caps at 5.                                                             |
| `requestTimeoutMs` | Per-request timeout, not a whole-audit deadline. Use an abort signal for a total time budget.                                             |
| `categories`       | Choose `seo`, `shopify`, `performance`, or `accessibility`. Omit to include all. Rule filtering is not a network-traffic filter.          |
| `useBrowser`       | Defaults to true. Set false to skip local Chromium and axe.                                                                               |
| `pageSpeedApiKey`  | Optional. A configured key or server-side `PAGESPEED_API_KEY` allows a separate PageSpeed request even when Chromium is disabled.         |
| `signal`           | Pass `controller.signal` and call `controller.abort()` to cancel, or use a timeout signal.                                                |
| `onProgress`       | Receives stage messages. Some stages have `completed` and `total`; these are stage counts, not overall percentages.                       |
| `customRules`      | Trusted local `AuditRule` implementations only. See [adding rules](ADDING_RULES.md) for `runRule` and `runAllRules`.                      |

The library rejects invalid inputs, cancellation, and certain network failures. Handle rejections at the caller. A failed optional measurement can instead produce a report containing unknowns. Read `limitations`, `crawl.blockedOrSkippedUrls`, `coreWebVitals.source`, and each rule's evidence. A resolved promise doesn't mean every check passed.

## Local HTTP API

The dashboard uses the Next.js Node runtime. Bind it to loopback, or use [deployment controls](DEPLOYMENT.md) for a trusted environment. Never send custom code, account credentials, or private preview tokens.

### POST /api/audit

Send `Content-Type: application/json`. Example body (substitute your authorized public URL):

```json
{
  "url": "https://store.example",
  "mode": "quick",
  "maxPages": 3,
  "categories": ["seo", "shopify"],
  "useBrowser": false
}
```

- The request object is strict. `url` is required and limited to 500 characters. The body limit is 4,096 bytes.
- Modes: `quick` (1–5 pages) or `standard` (1–25 pages). Without a mode, `maxPages` defaults to 10 and may not exceed 25. Unlike the library, invalid limits are rejected, not clamped.
- A provided `categories` array must contain 1–4 entries. `useBrowser` defaults to true. `pageSpeedApiKey` is optional (maximum 200 characters); prefer a private server setting. No deep mode, custom rules, or robots override is exposed.
- Normal success: `{ "report": ... }`. Request errors use `{ "error": "..." }`. Expect 400 for invalid data, 413 for an oversized body, 415 for the wrong media type, 429 with `Retry-After` when rate limited, or 422 for an audit that couldn't complete. A canceled non-streaming request may return 499 if the client is still connected.

### Streaming and cancellation

Append `?stream=1` or set `Accept: application/x-ndjson`. Validate the HTTP status **before** parsing the stream. Buffer incomplete lines between chunks and parse each newline-terminated JSON object:

| Type       | Payload  | Handling                                           |
| ---------- | -------- | -------------------------------------------------- |
| `progress` | `event`  | Render the stage and message.                      |
| `result`   | `report` | Terminal success. Save the full report.            |
| `error`    | `error`  | Terminal failure, even if the HTTP status was 200. |

An interrupted stream without a result is not a valid report. Cancel the fetch with an `AbortController`; closing a connection through a buffering proxy may delay server-side cancellation.

### POST /api/export/pdf

Send a JSON object containing only the complete `report` property from a trusted audit. The endpoint accepts up to 5 MiB and checks the report schema. Success returns `application/pdf` with a suggested filename. Don't treat the PDF endpoint as a general upload or archival service.

### GET /api/health

Returns `{ "status": "ok", "service": "shopaudit-web" }`. This is a process health check, not a live audit or a Chromium readiness test.

### Comparing reports with different samples

`compareReports(baseline, current).newlyPassed` counts rules that changed from fail to pass, not fixes to individual pages. The accompanying `pageRechecks` lists those rules' previously affected URLs. It distinguishes a URL listed as a final destination, redirected elsewhere, not listed in the new sample, or unknown. Even the same URL and checked count do not establish that the rule measured that page again. Recheck the original page and finding before marking a repair complete. No extra page requests are made.
