# @shopaudit/shared

Shared TypeScript report contracts, scoring, comparison, and URL helpers for [ShopAudit](https://github.com/allstartowerdefense4-jpg/shopaudit). Build the workspace before importing this package.

```ts
import { compareReports, type AuditReport } from "@shopaudit/shared";

export function review(before: AuditReport, after: AuditReport) {
  const change = compareReports(before, after);
  return {
    delta: change.overallDelta,
    review: change.newlyFailed.map((rule) => rule.id),
    warnings: change.warnings,
  };
}
```

Review scope, integration sources, and coverage before interpreting a delta. A null score or delta is not a zero. URL helpers alone are not a network security boundary. See the [scoring guide](https://github.com/allstartowerdefense4-jpg/shopaudit/blob/main/docs/SCORING.md).

License: MIT.
