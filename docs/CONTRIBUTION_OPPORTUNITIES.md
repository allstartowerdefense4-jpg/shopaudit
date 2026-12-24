# 15 possible contributions

These are proposals, not filed issues, commitments, or claims of user demand. Check the current implementation and [existing work](https://github.com/allstartowerdefense4-jpg/shopaudit/issues) first. Each item has a concrete acceptance test. Use synthetic data, not private merchant reports.

## Documentation and fixtures

1. **French merchant walkthrough.** Translate the first audit, coverage explanation, and one fix in each category. Ask a French-speaking reviewer to follow the steps against the example report and verify the button labels.
2. **Keyboard and screen reader test script.** Document one complete example-report review with NVDA and one with VoiceOver. Record versions, expected announcements, actual observations, and any untested steps.
3. **Theme Check pairing example.** Supply a small Liquid fixture and matching public HTML fixture that illustrate a source lint issue and a separate output issue. Explain why neither tool finds both.
4. **Multi-market example set.** Build synthetic English and French Canadian product pages with reciprocal alternates and different currencies. Include a deliberately mismatched control and document which signal each variant tests.
5. **Merchant glossary.** Map unfamiliar report terms to visible store examples and counterexamples. Include terms such as canonical, origin, layout shift, JSON-LD, and suppression by robots.

## Engine and report quality

6. **Localized product copy heuristics.** Evaluate the description-length rule against languages without whitespace-delimited words. Compare candidate segmentation against reviewed short and long examples; avoid treating an unsupported language as a failure.
7. **Responsive image candidate testing.** Add fixtures for multiple `picture` sources, media conditions, and density descriptors. Distinguish declared candidate widths from the image a browser actually chose at two viewport sizes.
8. **Redirect evidence for theme migrations.** Retain a bounded summary of already-validated redirects and show source, final destination, and hop count. Keep credentials and sensitive query values out of reports and preserve all network limits.
9. **Comparison by page, not just by rule.** Compare already lists old affected URLs to recheck when a rule starts passing. A future improvement is explicit per-page rule outcomes, including for rules that still fail elsewhere; only comparable measurements could verify individual repairs.
10. **Right-to-left report support.** Build a small mixed Arabic and English fixture and check reading order, wrapped URLs, font support, and copyable text in exported PDFs. Document any font license and size impact.

## Dashboard and integrations

11. **Portable JSON Schema.** Publish a versioned, machine-readable contract alongside synthetic valid and invalid examples. Test that schema and runtime validation agree on nullable values and older optional fields.
12. **Privacy-preserving sharing.** Add an explicit sanitized export mode with a preview of removed parameters and replaced identifiers. Check that repeated URLs map consistently without mutating the original history.
13. **Bulk history migration.** Prototype an opt-in IndexedDB migration for larger archives. Test interrupted migration, quota errors, duplicate IDs, and rollback without deleting the original backup.
14. **Independent web rendering tests.** Add WebKit or Firefox coverage for history imports, downloads, keyboard focus, and the small-screen comparison view. Keep these browser tests separate from the Chromium storefront measurement engine.
15. **New-regressions-only CI gate.** Distinguish newly failing rules from unresolved baseline findings. Define behavior for mismatched scoring versions, changed samples, and previous unknowns; test exit codes and workflow summaries against known files.

Start with [contribution guidelines](../CONTRIBUTING.md). Discuss new dependencies, changes to scoring, and network work before implementation.
