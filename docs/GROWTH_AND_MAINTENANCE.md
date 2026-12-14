# Maintaining ShopAudit

Use repeatable examples and real reports of merchant problems to decide what to build. The project does not need access to private stores to accept a bug report.

## Triage

1. Redirect security-sensitive reports to the [security policy](../SECURITY.md). Ask for a synthetic reproduction rather than the store's full report.
2. Classify the problem: inaccessible page, missing measurement, parser error, rule logic, scoring, display, or export. Establish where the evidence first diverges.
3. Reproduce with a small fixture. For a false positive, include an equally small failing control to prevent an overbroad fix.
4. Record expected behavior, affected versions, and remaining limitations. Link duplicates to the existing issue rather than inflating the queue.
5. Close the loop with the reporter after verification. A merged fix and a released fix are different milestones.

## Changes to dependencies and checks

Review proposed [dependency updates](../.github/dependabot.yml) before merging. Check the pinned package manager, workspace lockfile, browser versions, and changelogs together. Re-run browser and report tests after Playwright, axe, parser, or PDF changes. A new version of an analyzer can change results without a merchant changing a theme.

Treat scoring changes as data migrations: document the methodology version, compare against archived synthetic fixtures, and explain any differences. Don't replace historical reports with newly calculated scores.

## Helpful project material

A practical guide should show a reproducible failure, the exact source responsible, a minimal fix, and a rerun under matching settings. Good examples include an app adding a second canonical, a product image missing dimensions, or broken label references in repeated theme sections.

Use only labeled sample data or material explicitly permitted for sharing. Don't infer adoption from CI installations or present screenshots as customer endorsements. See [support](../SUPPORT.md), the [contribution ideas](CONTRIBUTION_OPPORTUNITIES.md), and the [release checklist](RELEASE_CHECKLIST.md).
