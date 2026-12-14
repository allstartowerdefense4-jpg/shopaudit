# Transparent Scoring Methodology (v1.0.0)

ShopAudit never fabricates scores or penalizes stores for checks it could not run.

## Rule Weights by Severity

| Severity | Weight |
| :--- | :---: |
| Critical | 18 |
| High | 10 |
| Medium | 5 |
| Low | 2 |

## Category Weights

| Category | Weight in Overall Score |
| :--- | :---: |
| SEO | 30% |
| Shopify Best Practices | 30% |
| Performance | 20% |
| Accessibility | 20% |

## Calculation Formula

1. **`unknown` Rules Are Excluded from Denominators**:
   If Chromium or a PageSpeed API key is unavailable, browser-only rules return `status: "unknown"` and do **not** contribute to `maxPossibleWeight` or `earnedWeight`. Instead, `coveragePercent` transparently reports the share of rules that were actually evaluated (`(pass + fail) / totalRules * 100`).
2. **Pass / Fail & Partial Credit**:
   - `pass` earns `1.0 × weight`.
   - `fail` earns `weight × min(0.75, passRatio)` when a rule checks multiple pages/items (so fixing 4 out of 5 pages improves your score while keeping full passes distinct from partial passes).
3. **Category Score**:
   `round((earnedWeight / maxPossibleWeight) * 100)` (or `null` if every rule in that category is `unknown`).
4. **Overall Score**:
   Weighted average of evaluated category scores, re-normalized across categories with non-null scores.
