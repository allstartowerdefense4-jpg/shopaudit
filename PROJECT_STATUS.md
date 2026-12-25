# ShopAudit project status

Updated 2026-12-25. The existing release remains on `main`; the platform candidate is on `feature/shopaudit-platform-upgrade`. See [development plan](DEVELOPMENT_PLAN.md), [release checklist](docs/RELEASE_CHECKLIST.md), and [run instructions](README.md).

## What works in the candidate

- **Core:** 76 distinct rules (24 SEO, 22 Shopify, 16 performance, 14 accessibility), evidence and measured coverage, custom trusted local rules, unknown/not-applicable handling and score-version comparison warnings.
- **Crawl:** cancellable quick (5), standard (25), and authorized deep (100) modes; same-origin bounded sitemap trees, robots compliance, crawl dedupe, request pacing, conservative retries, pinned Node HTTP destinations and bounded browser checks. Deep is not exposed in the web UI.
- **Dashboard:** new desktop/mobile landing and dashboard, examples, live progress and cancel/retry, merchant/developer guidance, sortable inventory, previews, task completion, comparisons, and importable local history.
- **Reports and CI:** branded PDF, JSON, CSV, Markdown and offline HTML; CLI flags/config/list-rules; reusable action with artifacts, comparison and a severity gate.
- **Maintainer setup:** frozen installs, Playwright end-to-end checks, a documentation link check, a Linux Docker CI smoke job and a manual source/package preparation workflow without publishing.

## December 25 update

- A fresh clone following the old source-install blocks landed on `main` (`1fead8f`), not the pictured candidate (`22510f1`). Both checkouts identify as 0.1.0 and pin the same pnpm version. The source guide now selects the checkout once, verifies branch and revision before installation, and takes testers directly to the built-in example.
- Windows first-run smoke at `22510f1`: a fresh working tree with process-local Node 24.24.0 and pnpm 12.29.0 passed frozen install (220 packages reused from the local pnpm cache) and workspace build. The documented `pnpm.cmd dev` command served loopback; `/api/health` returned HTTP 200 and `status: ok`. Headless Chromium opened the sample report from the landing page with external requests and audit submissions blocked; neither was attempted.
- This was not a fresh OS or a cold network install. No storefront was scanned, no global tool was changed, and no application, lockfile, Docker or CI configuration changed.

## December 24 update

- Compare separates aggregate fail-to-pass transitions from repairs. The dashboard, CLI and Action no longer call a page fixed based on a different sample. The comparison lists old affected URLs for recheck and notes redirects or missing sample evidence without making network requests.
- Current reports do not record explicit per-page pass outcomes. Even an identical final URL in a later crawl does not verify a fix.
- Windows verification: 231 unit/integration tests and six browser regressions against both production and development builds passed. No additional rule, score change or live-store access.

## December 23 update

- Added a local-only, single-finding tester ticket with a strict registry/status/page-type/browser-state allowlist, a read-only exact preview, clipboard copy and manual fallback. It excludes raw report fields, and does not submit anything. Build revision and scan mode stay explicitly unknown rather than trusting imported data. The price check links only to a static synthetic test.
- Added five unit cases, including exact rule registry parity and nested private-data injection, plus a browser regression for clipboard success and failure. 222 unit/integration tests and five production browser checks passed; build, types, lint, documentation links and formatting (Windows line endings normalized by the checker) passed.

## December 22 update

- Product-offer pricing now detects an explicitly marked regular/strikethrough price below the active price in the same sampled offer and currency. It does not compare separate variant offers or infer the price customers see; ambiguous pairs and qualifying conditions call for manual review and are excluded from measured coverage.
- Added 13 sanitized regression cases (217 unit/integration tests passed). The rule count remains 76. The merchant checklist now explains how to verify compare-at display separately. Windows production build, typecheck, lint, formatting, documentation links and four production browser checks passed.

## December 21 update

- The product-description check now uses copy identifiable in the sampled storefront HTML, not JSON-LD alone. Missing or conflicting measurements call for manual review; the audit does not certify what a browser renders or whether copy came from a supplier.
- Variant URLs, tracking parameters, and collection aliases no longer make one product look like multiple products with duplicate copy. Distinct products with identical measured copy in the same locale still produce a finding.
- Windows build, lint, typecheck, formatting, documentation links, 204 unit/integration tests and four browser checks in both development and production passed.

## December 20 update

- A policy link that redirects to the homepage, to a different policy or to an unconfirmed destination no longer earns a pass just because it returns HTTP 200. The audit reuses the final URL seen in the existing crawl; no extra page requests are made.
- Windows build, lint, typecheck, formatting, documentation links, 193 unit/integration tests and four browser regressions in both development and production passed.

## December 19 update

- When a known broken policy link has an unverified alternative, the policy type now calls for manual review instead of failing. The confirmed broken link remains in the report. Missing policy links and policy types whose destinations are all confirmed broken still fail.
- The quick-start guide now includes a manual product-page versus shipping-policy check for the same market. The audit does not determine checkout rates or delivery coverage.
- Windows build, lint, typecheck, 182 unit/integration tests and four production browser tests passed.

## December 18 update

- Offer currency checks now flag missing or malformed codes in sampled product markup. Separate currencies and unresolved references call for manual review instead of a failure. The check does not verify displayed or checkout currency.
- 177 Windows unit/integration tests passed, including 10 new fixtures. The overall rule count remains 76.

## December 17 update

- The variant-form rule now checks whether the variant in a product landing URL agrees with an unambiguous selection in the initial HTML. Conflicting or unavailable evidence is marked unknown; no cart form is submitted.
- 167 Windows unit/integration tests passed, including 11 new fixture cases. The overall rule count remains 76.

## December 16 update

- Policy checks now separate reachable destinations, observed 404/410 responses, and links the crawl did not verify. Product links no longer satisfy policy checks. The crawler reuses sampled responses without extra requests.
- The README now shows how to start the candidate branch and test the exact public URL buyers receive.
- 156 unit/integration tests passed on Windows, including 12 new regression cases. Re-audit before comparing old and new policy findings: an earlier pass may have meant a link was merely present.

## Verified

- Windows: production build, lint, typecheck, 144 unit/integration tests and 4 Playwright tests passed against both development and production.
- V8 coverage: 66.80% lines, 60.77% branches, 66.67% statements and 58.35% functions. End-to-end runs are separate.
- Local production API returned a 76-rule audit for two real storefront pages with measured progress; rendered a valid PDF. Chromium separately confirmed observable versus measured resource totals.
- Screenshot examples: [desktop landing](docs/screenshots/landing-desktop.png) and [mobile sample report](docs/screenshots/sample-dashboard-mobile.png). Sample scores are illustrative, not merchant data.

## Limits and next steps

- The candidate is suitable to try locally or in a controlled deployment. Public audit hosting is not ready without authentication, quotas and egress isolation. No npm packages, release, hosted app, or merchant changes were made.
- History is limited to 15 browser-local reports. No IndexedDB, historical charts, full waterfall, per-rule budget editor or partial report resume after cancellation.
- macOS and new Docker builds were not exercised locally. Check Linux and Docker results on the feature branch before merging.
- Best follow-up: improve tests and failure recovery based on CI and real tester feedback, then revisit rule coverage and resource reporting. Commit only meaningful, verified changes.
