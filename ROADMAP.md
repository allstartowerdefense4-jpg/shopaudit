# Roadmap

ShopAudit is developed in transparent phases. This roadmap tracks genuine upcoming engineering work and open-source priorities.

## Phase 1 — Foundation & MVP (Completed)

- Monorepo setup (`shared`, `core`, `cli`, `web`)
- SSRF-safe fetcher and `robots.txt` / `sitemap.xml` parser
- Shopify platform detection
- Core SEO, Performance, Shopify, and Accessibility rules
- CLI & Web Dashboard with JSON export and Vitest suite

## Phase 2 — Advanced Auditing (Completed)

- Multi-page prioritized crawling (home, products, collections, policies)
- Broken internal link sampling & image asset size/format `HEAD` checks
- Headless Chromium + `axe-core` WCAG 2.1 A/AA integration
- Optional Google PageSpeed Insights v5 integration

## Phase 3 — Product Polish (Completed)

- PDF (`pdfkit`) and CSV report exports
- Browser-local audit history and before-and-after comparison view
- Responsive UI, dark/light mode, and manual accessibility checklist

## Phase 4 — Open-Source Launch Readiness (Completed)

- MIT license, `CONTRIBUTING.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md`
- GitHub Actions CI, issue/PR templates, Dockerfile, and deployment guide
- Modular rule authoring guide (`docs/ADDING_RULES.md`)

## Phase 5 — Community & Ecosystem Work (In Progress)

- **Additional Rules (Implemented)**: Twitter/X Card tags, favicon verification, `hreflang` validation for Shopify Markets, HTML payload bloat rule.
- **GitHub Action (Implemented and verified on GitHub)**: Reusable GitHub Action wrapper so Shopify theme repositories can run `shopaudit --fail-on critical` on preview URLs in PRs.
- **Shopify Theme Check Companion Guide (Implemented)**: Document pairing ShopAudit (live storefront audit) with `@shopify/theme-check` (static Liquid linting).
- **Internationalization**: Support localized recommendation text and non-English store heuristics.
- **Verify npm Package Name & Publish**: Confirm `shopaudit` / `@shopaudit/*` availability on npm before publishing `v0.1.0`.
