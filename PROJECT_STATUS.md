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
- 28 modular audit rules across SEO (9), Performance (6), Shopify Best Practices (8), and Accessibility (5), all supporting `pass`, `fail`, and `unknown` states.
- X Card metadata, favicon declaration, hreflang markup, and decoded HTML payload budget checks.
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
- `.github/workflows/ci.yml`, GitHub issue/PR templates, reusable root composite storefront audit action and manual smoke workflow, `Dockerfile`, `docker-compose.yml`.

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

## Verification (2026-12-14)

- Baseline before edits: 14 tests across 6 files, typecheck, lint, and an Allbirds public Shopify storefront smoke (3 pages) passed.
- Final checks: `pnpm test` (21 tests across 7 files), `pnpm typecheck`, `pnpm lint`, and `pnpm build` all passed.
- Ran the composite action's local Node entry point against `https://www.allbirds.com/` with Chromium enabled and a 3-page limit. Shopify detection was high confidence, all 28 rules were returned, Chromium provided timing data, and axe evaluated two rendered pages.
- The action runner wrote a JSON report path to `GITHUB_OUTPUT` and preserved the CLI's exit code 1 when findings exceeded the severity threshold. Invalid page-limit input returned code 2.
- `actionlint` passed for CI and the manual action smoke workflow. The action's npm bootstrap resolved pnpm 12.29.0. CI now follows the package manager pinned in `package.json` instead of hardcoding pnpm 10.
- Production Next.js smoke: homepage and health returned 200; PDF export returned 200 with a valid PDF from the new audit report.

- GitHub hosted checks passed on the hosted-smoke branch: [CI](https://github.com/allstartowerdefense4-jpg/shopaudit/actions/runs/49243652727) and [storefront audit with JSON artifact](https://github.com/allstartowerdefense4-jpg/shopaudit/actions/runs/49243652672).

## Source release preparation

- Added the Theme Check companion guide and first-release checklist. The CLI quickstart now uses the built checkout, not unpublished npm packages.
- Local web and Compose defaults are loopback-only. Public hosting of the audit API is not release-ready; source access and a public static example can be released independently.
- All 21 tests, typecheck, lint, and Next.js build passed again. The updated Dockerfile was not executed; Docker was not available on this computer.
- npm registry returned 404 for shopaudit, @shopaudit/core, and @shopaudit/shared. This confirms no public listing was found, not ownership of the names or scope.

## Known Limitations

- The private GitHub repository has the full source on the hosted-smoke branch only; main is unchanged.
- Browser-enabled CI installs Chromium headless shell when requested. For local runs, install it with `pnpm --filter @shopaudit/core exec playwright install --only-shell chromium` or use `--no-browser` to keep browser-only findings unknown.
- New metadata checks are intentionally bounded: favicon and X Card rules inspect declarations, not real previews or asset availability; hreflang validates HTML declarations, not reciprocity, HTTP headers, or sitemap alternates. The HTML budget uses decoded bytes, not transfer bytes.
- Confirm npm package and scope availability right before publishing; no package was published.

## Next Development Steps

1. When approved, merge the verified release-prep branch to main and recheck CI. Public visibility requires separate owner approval.
2. Publish the source release only after approval; gather real tester feedback before applying to Codex for Open Source.
