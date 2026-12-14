# ShopAudit

**Free, open-source Shopify storefront auditing tool** — inspect SEO, Performance, Shopify best practices, and WCAG Accessibility from a web dashboard, CLI, or TypeScript library.

- **License:** MIT
- **Cost:** 100% free to run locally or self-host (no mandatory paid APIs, AI keys, databases, or Shopify Admin credentials)
- **Scope:** Read-only analysis of public storefronts with bounded crawling. The dashboard is intended for local or trusted use.

---

## Three Ways to Use ShopAudit

### 1. Web Dashboard (`@shopaudit/web`)

A Next.js + Tailwind CSS interface with:
- Real-time audit progress streaming
- Overall score (0–100) and category breakdown (SEO, Shopify, Performance, Accessibility)
- Searchable, filterable findings with exact affected URLs and step-by-step Shopify fixes
- Downloadable **PDF**, **JSON**, and **CSV** reports
- Browser-local audit history and before-and-after report comparisons
- Dark and light mode

### 2. Command-Line Tool (`shopaudit`)

```bash
# Terminal summary
node packages/cli/dist/index.js https://example.com

# JSON output for CI or scripting
node packages/cli/dist/index.js https://example.com --format json

# Generate a formatted PDF report
node packages/cli/dist/index.js https://example.com --output report.pdf

# Export CSV or compare against an earlier baseline
node packages/cli/dist/index.js https://example.com --output report.csv
node packages/cli/dist/index.js https://example.com --compare baseline.json --fail-on critical
```

> Run these commands from a built source checkout. ShopAudit packages are not published to npm.

### 3. TypeScript / Node.js Library (`@shopaudit/core`)

```ts
import { runStoreAudit, exportReportToPdf } from "@shopaudit/core";

const report = await runStoreAudit("https://example-store.com", {
  maxPages: 12,
  useBrowser: true,
});

console.log(report.score.overall, report.shopify);
```

---

## What ShopAudit Checks

| Pillar | Weight | Examples of Checks |
| :--- | :---: | :--- |
| **SEO** | 30% | Missing/duplicate titles & meta descriptions, heading hierarchy, canonical URLs, `robots.txt` & `sitemap.xml`, `noindex` detection, Open Graph tags, broken internal links |
| **Shopify Best Practices** | 30% | Platform & theme detection, `Product` JSON-LD & availability schema, collection SEO copy, policy page links, product description depth/duplication, responsive image `srcset` |
| **Performance** | 20% | Image payload sizes & WebP/AVIF checks, lazy loading & CLS dimensions, render-blocking `<head>` scripts/CSS, third-party app script inventory, Core Web Vitals (Playwright / optional PSI) |
| **Accessibility** | 20% | Automated WCAG 2.1 A/AA checks via `axe-core`, image `alt` text, form labels, landmarks & zoomable viewport, keyboard skip-links & focus readiness, explicit manual review checklist |

See [docs/SCORING.md](docs/SCORING.md) for the exact scoring formula and how `unknown` states are handled transparently.

---

## Local Development Setup

**Prerequisites:** Node.js 22+ and the pnpm version pinned in `package.json`.

```bash
# 1. Install workspace dependencies
pnpm install --frozen-lockfile

# 2. (Optional) Install Chromium for Playwright & axe-core runtime checks
pnpm --filter @shopaudit/core exec playwright install chromium

# 3. Build shared, core, CLI, and web packages
pnpm build

# 4. Run the test suite
pnpm test

# 5. Start the web dashboard on http://localhost:3000
pnpm dev
```

Or run the CLI directly from the workspace:

```bash
node packages/cli/dist/index.js https://your-shopify-store.com
```

---

## Monorepo Architecture

```text
apps/
  web/        Next.js 16 + React 19 + Tailwind CSS v4 dashboard & API routes
packages/
  shared/     Types, scoring methodology, report comparison, URL/IP validators
  core/       Independent crawler, SSRF guard, Playwright/axe runner, 28 rules, PDF/CSV/JSON exporters
  cli/        Commander-based CLI (`shopaudit`)
docs/         Architecture, adding rules, API, CLI, scoring, deployment, OSS maintenance guides
examples/     Sample audit report fixtures (clearly labeled as illustrative examples)
```

---

## Security, Privacy & Honest Limitations

- **SSRF Protection:** Rejects `localhost`, `.local`/`.internal` hostnames, private IPv4/IPv6 ranges, cloud metadata IPs (`169.254.169.254`), non-HTTP(S) schemes, and unsafe HTTP redirects after DNS lookup. Playwright subresource requests are filtered through the same guard.
- **Respectful Crawling:** Reads `robots.txt`, bounds crawl depth (`maxPages`, `maxConcurrency`), enforces request timeouts and response byte limits, and never bypasses storefront passwords or logins.
- **No Fabricated Measurements:** If Chromium or a Google PageSpeed Insights API key is unavailable, browser-dependent rules report `status: "unknown"` with the exact reason rather than guessing or fabricating scores.
- **Manual Accessibility Review:** Automated checks catch structural WCAG barriers (~30–50% of criteria). ShopAudit always includes a manual review checklist for keyboard flows, screen-reader announcements, and alt-text quality.

For theme CI, see [the GitHub Action](docs/GITHUB_ACTION.md) and [pairing ShopAudit with Shopify Theme Check](docs/THEME_CHECK.md). For a first public release, see the [release checklist](docs/RELEASE_CHECKLIST.md).

See [SECURITY.md](SECURITY.md) and [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for self-hosting details and limitations.

---

## Contributing

Contributions are warmly welcomed! Start with [CONTRIBUTING.md](CONTRIBUTING.md) and [docs/ADDING_RULES.md](docs/ADDING_RULES.md) to add a new audit rule in a single self-contained TypeScript module.

See [ROADMAP.md](ROADMAP.md) and [PROJECT_STATUS.md](PROJECT_STATUS.md) for current priorities and genuine beginner-friendly issues.
