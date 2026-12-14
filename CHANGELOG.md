# Changelog

## Unreleased

- Add X Card metadata, favicon declaration, hreflang validation, and HTML payload budget rules.
- Add a reusable GitHub Action that audits public storefront previews and exposes a JSON report.
- Expand storefront checks with confirmed findings, heuristics, recommendations, and explicit unavailable/not-applicable states.
- Add cancellable audits, crawl modes, store inventory, resource measurements, a redesigned dashboard and local history tools.
- Add Markdown and offline HTML reports, CLI configuration and list-rules, and repeatable browser tests.
- Document conservative hosting and prepare package archives without publishing them.

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2026-12-14

### Added

- Monorepo architecture with `@shopaudit/shared`, `@shopaudit/core`, `shopaudit` CLI, and `@shopaudit/web`.
- SSRF-protected HTTP fetcher (`safeFetch`) blocking private/reserved IPv4 & IPv6 ranges, cloud metadata endpoints, and unsafe redirects.
- Storefront crawler respecting `robots.txt`, parsing `sitemap.xml`, sampling representative home/product/collection/policy pages, and checking internal links and image sizes.
- Shopify platform & theme detection.
- Optional Playwright + `axe-core` runner with subresource SSRF filtering and graceful degradation.
- Optional Google PageSpeed Insights v5 integration with fallback to local Playwright timings.
- 24 modular audit rules across SEO, Performance, Shopify Best Practices, and Accessibility with `pass`, `fail`, and `unknown` states.
- Transparent, deterministic severity-weighted scoring methodology and before-and-after report comparison.
- JSON, CSV (formula-injection safe), and PDF (`pdfkit`) report exporters.
- Next.js 16 + Tailwind CSS v4 web dashboard with dark/light mode, streaming progress, searchable/filterable findings, and browser-local audit history.
- Vitest test suite, GitHub Actions CI, Docker setup, and documentation.
