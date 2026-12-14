# ShopAudit platform upgrade

Branch: `feature/shopaudit-platform-upgrade`. Base: public `main` at `1fead8f`. Keep `main` stable. No release publication, public app deployment, or changes to merchant stores.

| Phase                 | Implemented and checked                                                                                                                     | Remaining                                                                                                            |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| 1. Engineering review | Inspected app, CLI, shared and core, the lockfile, CI and hosting. Fixed import validation, scoring, crawling and reporting issues.         | Repeat dependency audits and clean verification before merging.                                                      |
| 2. UI                 | Responsive landing and live report, accessible options, genuine NDJSON progress, cancel/retry, light/dark mode.                             | Expand manual assistive-technology and layout checks.                                                                |
| 3. Rules              | 76 distinct registered rules with evidence, assessment labels, and separate unknown and N/A states.                                         | Add fixtures for older rule edge cases; do not pad the count.                                                        |
| 4. Fix guidance       | Shared rule metadata and reusable Shopify fix guides, developer details, action checklist and verification steps.                           | Expand Shopify references where changes require human review.                                                        |
| 5. Crawl              | Quick/standard/authorized-deep budgets, bounded nested sitemaps, dedupe, Node address pinning, pacing, limited retries and cancellation.    | No partial/rerunnable recovery after cancel, crawl cache or general depth traversal. Browser egress is not isolated. |
| 6. Performance        | Separate lab and field values, sampled request counts and measured resource sizes, bounded coverage.                                        | No full resource waterfall or separate Lighthouse runner.                                                            |
| 7. Reports            | PDF, JSON, CSV, Markdown and offline HTML; local import/backup/search/rename/delete and comparison warnings.                                | No IndexedDB or historical charts.                                                                                   |
| 8. Merchant workflows | Prioritized completable action plan, product/image/link samples, search and social simulations, coverage, merchant/developer modes.         | No inline external image loading; inventory is sampled. Per-rule thresholds are still fixed.                         |
| 9. Developers         | Typed core options, individual/custom local rules, CLI config and formats, reusable action baseline/JSON summary, dry-run package workflow. | No registry publication; optional release authorization remains separate.                                            |
| 10. Verification      | 144 unit/integration tests, 4 Playwright regressions, V8 coverage, build, types, lint, live API and PDF smoke.                              | Grow coverage of release-platform and browser UI edge cases.                                                         |
| 11. Open source       | Contributor docs, issue forms, dependency configuration, sample report, real screenshots and contribution backlog.                          | Collect real feedback and repros after review; don't fabricate adoption or activity.                                 |
| 12. Readiness         | Local/trusted-use candidate with verified Windows production app; feature branch CI covers Linux and Docker.                                | macOS was not run locally. Don't offer a public auditing endpoint without independent egress/auth controls.          |

## Verification snapshot

- 76 rule IDs; 144 automated unit/integration tests plus 4 browser tests in both development and production.
- V8: 66.80% lines, 60.77% branches, 66.67% statements, 58.35% functions. Browser tests are separate and do not contribute to those percentages.
- Local production stream generated a valid 76-rule, two-page report and PDF from a Shopify storefront. Chromium transfer measurements were separately verified with a live test.
- Next: inspect hosted CI and prioritize actual regressions or user friction. See [project status](PROJECT_STATUS.md).
