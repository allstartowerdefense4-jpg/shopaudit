# Scoring methodology 1.1.0

The score summarizes measured checks, not the probability of sales, a search ranking, or an accessibility certification. Read it alongside coverage and the sampled URLs.

## Outcomes

| Status           | Meaning                                            | Counts toward score?         | Counts toward coverage denominator? |
| ---------------- | -------------------------------------------------- | ---------------------------- | ----------------------------------- |
| `pass`           | The evaluated check passed.                        | Yes                          | Yes                                 |
| `fail`           | One or more measured conditions failed.            | Yes, possibly partial credit | Yes                                 |
| `unknown`        | The check couldn't produce a reliable measurement. | No                           | Yes                                 |
| `not_applicable` | The sampled content is outside the check's scope.  | No                           | No                                  |

Only included rules count. Coverage is `round(100 × (pass + fail) / (pass + fail + unknown))`, or 0 if the denominator is empty. It measures **rules**, not the fraction of the shop crawled. One rule can be measured on only some relevant pages. Inspect its counts, evidence, and caveats.

## Calculation

1. A critical rule has weight 18, high 10, medium 5, low 2. A pass earns its entire weight. A fail earns `weight × min(0.75, passRatio)`, with a missing ratio treated as zero. This caps partial credit even if only one of many pages fails.
2. A category score is `round(100 × earned weight / evaluated weight)`. If no rule in a category is evaluated, the category score is `null`.
3. Combine the rounded category scores: SEO 30%, Shopify 30%, performance 20%, accessibility 20%. Divide by the sum of weights of scored categories and round the result. If none are scored, the overall result is `null`, not zero.

## Worked example (illustrative only)

Take a six-rule selection. SEO has one high pass and one medium fail with four of five pages passing. Accessibility has a low pass, a low fail with no partial credit, and one unknown. Shopify has a single inapplicable rule.

- SEO earns `10 + 5 × 0.75 = 13.75` out of 15, rounded to **92**.
- Accessibility earns 2 out of 4, or **50**. The unknown doesn't change that score.
- Overall: `round((92 × 0.30 + 50 × 0.20) / 0.50) = 75`. No Shopify or performance weight is used.
- Coverage: 4 evaluated rules out of 5 applicable, or **80%**. The inapplicable rule doesn't lower coverage.

## Comparing reports

A score change can reflect different pages, category selections, custom checks, or integration sources. A new failure after a prior unknown isn't proof that the store got worse. A rule absent from the previous report has no baseline match. Check comparison warnings and coverage differences. Numerical score deltas are unavailable when methodology versions differ or the relevant score is null.

The implementation and test cases are in [shared scoring](../packages/shared/src/scoring.ts) and [scoring tests](../packages/shared/tests/scoring.test.ts).
