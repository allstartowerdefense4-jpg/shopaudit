# ShopAudit — Project Status

**Last Updated:** 2026-12-14

## Completed Features

### Monorepo & Shared (`@shopaudit/shared`)
- TypeScript monorepo using `pnpm` workspaces (`/apps/web`, `/packages/core`, `/packages/cli`, `/packages/shared`, `/docs`, `/examples`).
- Complete `AuditReport`, `RuleResult`, `ScoreBreakdown`, `ManualCheckItem`, `AuditComparison` contracts.
- Transparent, deterministic severity-weighted scoring (`calculateScoreBreakdown`) that excludes `unknown` rules from denominators and tracks `coveragePercent`.
- Before-and-after report comparison helper (`compareReports`).
- URL & SSRF IP validator (`normalizeTargetUrl`, `isPrivateOrReservedIp`, `isBlockedHostname`) covering IPv4 private/loopback/CGNAT/link-local/metadata and IPv6 ULA/link-local/loopback/IPv4-mapped ranges.

### Core Auditing Engine (`@shopaudit/core`)
- SSRF-safe HTTP fetcher (`safeFetch` + `assertPublicHost`) with DNS IP checking, manual redirect hop validation (max 5), timeouts, and streaming byte caps.
- `robots.txt` parser (`parseRobotsTxt`) with `Allow`/`Disallow` longest-match precedence and `Sitemap:` discovery.
- XML sitemap & Shopify sitemap-index crawler (`fetchSitemapUrls`).
- Rate-limited, concurrency-bounded storefront crawler (`crawlStorefront`) prioritizing homepage, products, collections, and policies, plus bounded internal link checks and image `HEAD` size/format sampling.
- Shopify platform, theme, and domain detection (`detectShopify`).
- Headless Chromium + `axe-core` runner (`runPlaywrightAudit`) with subresource SSRF route filtering and graceful degradation when Chromium is unavailable.
- Optional Google PageSpeed Insights v5 client (`gatherCoreWebVitals`) with graceful fallback to Playwright timings or `unavailable`.
- 24 modular audit rules across SEO (8), Performance (5), Shopify Best Practices (6), and Accessibility (5), all supporting `pass`, `fail`, and `unknown` states.
- JSON, CSV (formula-injection safe), and PDF (`pdfkit`) report exporters.

### CLI (`shopaudit`)
- `shopaudit <url>` supporting `--format table|json|csv|pdf`, `--output <path>`, `--max-pages`, `--no-browser`, `--psi-key`, `--compare <baseline.json>`, and `--fail-on <severity>`.

### Web Application (`@shopaudit/web`)
- Next.js 16 + React 19 + Tailwind CSS v4 dashboard with dark/light mode.
- `/api/audit` endpoint with per-IP rate limiting, Zod validation, and real-time NDJSON progress streaming.
- `/api/export/pdf` endpoint returning generated PDF binaries.
- Searchable/filterable findings, expandable Shopify-specific fix instructions, crawled pages table, manual accessibility checklist, browser-local history (`localStorage`), and before-and-after comparisons.

### Open-Source & DevOps
- `LICENSE` (MIT), `README.md`, `CONTRIBUTING.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md`, `CHANGELOG.md`, `ROADMAP.md`.
- `/docs/` guides (`ARCHITECTURE.md`, `SCORING.md`, `ADDING_RULES.md`, `CLI.md`, `API.md`, `DEPLOYMENT.md`, `GROWTH_AND_MAINTENANCE.md`).
- `/examples/sample-report.json` (labeled as illustrative fixture).
- `.github/workflows/ci.yml`, GitHub issue/PR templates, `Dockerfile`, `docker-compose.yml`.

## Architecture Decisions
- **Independent Core Engine**: `@shopaudit/core` has zero dependency on Next.js so it works identically in Node CLI, library consumers, and web API routes.
- **No Mandatory Paid Services or Databases**: Local browser `localStorage` handles history and comparisons; Playwright + `axe-core` runs locally; Google PageSpeed Insights is strictly opt-in.
- **Honest `unknown` States**: Unmeasured checks never invent values or penalize scores.

## Commands to Run
- `pnpm install`
- `pnpm build`
- `pnpm test`
- `pnpm typecheck`
- `pnpm lint`
- `pnpm dev` (starts web dashboard on `http://localhost:3000`)
- `node packages/cli/dist/index.js <url>` (runs CLI directly)

## Test Results
- `pnpm build`: Passed (shared, core, cli, and Next.js 16 production build).
- `pnpm typecheck`: Passed across all 4 packages.
- `pnpm lint`: Passed with 0 errors and 0 warnings.
- `pnpm test`: 6 test files, 14 tests passed (SSRF/IP validation, scoring & comparison, robots.txt parser, Shopify detection & HTML parser, rule evaluations, JSON/CSV/PDF exporters).
- Live storefront CLI smoke test (`https://www.allbirds.com`, `--max-pages 5`): Passed; detected Shopify (`high` confidence), crawled 5 pages, generated PDF (14,049 bytes) and JSON (55,831 bytes) reports, and gracefully reported Chromium-dependent rules as `unknown` where Chromium binary was absent.
- Live Next.js server smoke test (`next start -p 3099`): Verified `/api/health` (200), `/` (200), `/api/audit` SSRF rejection (400), `/api/audit` live storefront run (200, 3 pages), and `/api/export/pdf` (200, valid `%PDF-` 11,884 bytes).

## Known Limitations / Bugs
- `shopaudit` npm package name returned 404 (unregistered) on `registry.npmjs.org` as of 2026-12-14; verify availability again right before publishing.
- Headless Chromium requires `npx playwright install chromium` in the environment; without it, browser-dependent rules cleanly report `unknown`.
- No live browser run with Chromium binary installed was executed in this environment because the Chromium binary was not downloaded; Playwright integration was verified up to browser launch fallback and SSRF route configuration in code.

## Next Development Steps
- Run full test, typecheck, lint, and real public Shopify storefront smoke audit.
- Implement beginner-friendly rule backlog (`seo-twitter-cards`, `shopify-favicon`, `shopify-hreflang-validation`, `perf-html-payload-size`).
- Prepare reusable GitHub Action wrapper for theme CI workflows.
