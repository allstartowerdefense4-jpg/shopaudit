# ShopAudit Architecture

ShopAudit is structured as a TypeScript monorepo so the core auditing engine has **zero dependency on Next.js or the web UI**.

```text
+-------------------------------------------------------------------+
|                        @shopaudit/shared                          |
|  Types · Scoring Math · Report Comparison · URL/IP SSRF Helpers   |
+-------------------------------------------------------------------+
                   ^                               ^
                   |                               |
+----------------------------------+               |
|         @shopaudit/core          |               |
|  - safeFetch (SSRF + redirects)  |               |
|  - robots.txt & sitemap parser   |               |
|  - Cheerio HTML parser           |               |
|  - Playwright + axe-core runner  |               |
|  - Optional PageSpeed client     |               |
|  - 24 modular audit rules        |               |
|  - JSON / CSV / PDF exporters    |               |
+----------------------------------+               |
          ^                     ^                  |
          |                     |                  |
+-------------------+   +-----------------------------------+
|  shopaudit (CLI)  |   |         @shopaudit/web            |
|  Commander binary |   |  Next.js 16 App Router + API      |
|  Table/JSON/CSV/  |   |  NDJSON streaming, PDF download,  |
|  PDF + CI fail-on |   |  Local history & comparison UI    |
+-------------------+   +-----------------------------------+
```

## Audit Execution Lifecycle

1. **URL Normalization & SSRF Check**: `normalizeTargetUrl` validates protocol (`http`/`https`), ports (`80`/`443`), and hostnames. `assertPublicHost` resolves DNS records and rejects private/reserved IPs.
2. **Robots & Sitemap Discovery**: Fetches `/robots.txt` and `/sitemap.xml` (including Shopify child sitemaps). If `robots.txt` disallows `/`, crawling stops cleanly and records the limitation.
3. **Representative Storefront Crawling**: Fetches homepage, then samples up to `maxPages` prioritizing `/products/*`, `/collections/*`, `/policies/*`, and `/pages/*` with bounded concurrency.
4. **Targeted Asset & Link Sampling**: Samples up to 25 internal links (`HEAD`/`GET`) for 4xx/5xx detection and up to 15 unique images (`HEAD`) for `Content-Length` and format (`WebP`/`AVIF` vs legacy) inspection.
5. **Optional Browser + `axe-core` Pass**: Launches headless Chromium with `context.route("**/*", ...)` filtering subresources through the same SSRF blocklist. Captures TTFB/FCP/LCP/CLS, keyboard checks, and WCAG 2.1 A/AA `axe-core` results. Degrades gracefully if Chromium is absent.
6. **Rule Evaluation & Scoring**: Runs all registered `AuditRule` modules, producing `pass`, `fail`, or `unknown` outcomes plus `manualChecks` and `limitations`.
