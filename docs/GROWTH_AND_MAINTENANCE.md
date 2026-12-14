# Growth, Community & Maintenance Plan (Phase 5)

This document outlines legitimate, non-spammy ways to grow ShopAudit, sustain open-source maintenance, and prepare a truthful application for OpenAI's Codex for Open Source program once real adoption metrics exist.

## 1. Legitimate Ways to Attract Users

- **Publish on npm & GitHub Releases** after verifying package name availability (`shopaudit`) and writing real release notes for `v0.1.0`.
- **Solve Real Merchant Pain**: Publish concise, practical walkthroughs showing merchants how to diagnose missing `Product` JSON-LD availability, heavy hero images, and leftover Shopify app scripts using ShopAudit.
- **Zero-Hype Documentation**: Keep screenshots, CLI examples, and limitations completely factual so developers trust the tool on first inspection.

## 2. Relevant Developer & Merchant Communities

- **Shopify Developer Community** (Shopify Community forums, Shopify Partners Slack/Discord, `r/shopify`, `r/ecommerce` — sharing helpful technical breakdowns rather than link-dropping).
- **Web Performance & Accessibility Communities** (WebPerf Slack, a11y Slack, Dev.to, Hashnode).
- **Show HN / Lobste.rs** once the repository has clean docs, working live/CLI demos, and verified benchmarks.

## 3. Useful Tutorials to Publish

1. *"Auditing a Shopify Dawn Theme in CI with `shopaudit` and GitHub Actions"*
2. *"How to Fix Missing Product Availability JSON-LD and Thin Collection SEO in Shopify"*
3. *"Writing Your First Custom SEO or Accessibility Rule in ShopAudit in 30 Lines of TypeScript"*

## 4. Open-Source Ecosystem Integrations

- **Shopify Theme Check (`@shopify/theme-check`)**: Pair static Liquid linting in the theme repo with ShopAudit live storefront checks in preview deployments.
- **axe-core (`deque/axe-core`)**: Already integrated; contribute back any Shopify-specific false-positive guidance or documentation.
- **GitHub Actions**: Provide a reusable workflow step (`--format json --fail-on critical`) for Shopify theme PRs.

## 5. Realistic Maintenance Process

- **Weekly triage**: Review new issues, reproduce bug reports against real public storefronts, and tag beginner-friendly tasks with `good first issue`.
- **PR review checklist**: Every new rule must include unit tests (`pass`, `fail`, `unknown`), honest limitations, and Shopify-specific fix instructions.
- **Monthly dependency & security updates**: Keep `playwright`, `axe-core`, `cheerio`, and `next` patched via Dependabot / Renovate.

## 6. Measuring Genuine Adoption (Verifiable Sources Only)

Only track metrics directly observable from public platforms:
- **GitHub**: Stars, forks, merged PRs, closed issues, Insights → Traffic & Dependency graph
- **npm**: Monthly package downloads from `npmjs.com` / `api.npmjs.org`
- **Container Registry**: Verified image pulls if published to GHCR

## 7. Future Codex for Open Source Application Template

> **Important:** Do **not** submit or populate this template with guessed or placeholder numbers. Replace every `[...]` field only with live, verifiable numbers from GitHub Insights and npm after the repository is public and has real activity.

- **Repository URL:** `https://github.com/[OWNER]/shopaudit`
- **Role:** Primary maintainer
- **Why this repo qualifies (draft shape, <= 500 chars):**
  `shopaudit is an open-source Shopify storefront auditor (CLI, library, and Next.js dashboard) for merchants and theme developers. [N] stars, [N] monthly npm downloads (npmjs.com/package/shopaudit). Last 90 days: [N] commits, [N] releases, [N] PRs merged. It catches SEO, schema, performance, and WCAG regressions before storefronts ship. I maintain the core engine, triage issues, and review every PR.`
- **How Codex will be used:**
  1. First-pass PR review on new audit rules and SSRF/security changes before maintainer review.
  2. Triage and deduplicate bug reports with storefront reproduction details.
  3. Draft release notes and migration notes from merged PRs.
