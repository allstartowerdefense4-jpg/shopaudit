# Programmatic & HTTP API Reference

## `@shopaudit/core` (Node.js / TypeScript)

```ts
import {
  runStoreAudit,
  exportReportToJson,
  exportReportToCsv,
  exportReportToPdf,
} from "@shopaudit/core";

const report = await runStoreAudit("https://example-store.com", {
  maxPages: 10,
  maxConcurrency: 3,
  requestTimeoutMs: 12000,
  useBrowser: true,
  respectRobotsTxt: true,
  pageSpeedApiKey: process.env.PAGESPEED_API_KEY,
  onProgress: (ev) => console.log(ev.stage, ev.message),
});

const pdfBuffer = await exportReportToPdf(report);
```

## `@shopaudit/web` HTTP Endpoints

### `POST /api/audit`
Runs an audit on a public storefront URL. Protected by per-IP rate limiting (6 requests/minute).

**Request Body:**
```json
{
  "url": "https://example-store.com",
  "maxPages": 10,
  "useBrowser": true,
  "pageSpeedApiKey": ""
}
```
Pass `?stream=1` or `Accept: application/x-ndjson` to receive newline-delimited JSON progress events followed by `{ "type": "result", "report": ... }`.

### `POST /api/export/pdf`
Accepts `{ "report": AuditReport }` and returns a downloadable `application/pdf` binary.

### `GET /api/health`
Returns `{ "status": "ok", "service": "shopaudit-web" }`.
