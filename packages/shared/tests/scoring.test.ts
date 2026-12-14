import { describe, expect, it } from "vitest";
import {
  calculateScoreBreakdown,
  compareReports,
  type AuditReport,
  type RuleResult,
} from "@shopaudit/shared";

function makeRule(
  overrides: Partial<RuleResult> & Pick<RuleResult, "id" | "category" | "severity" | "status">,
): RuleResult {
  return {
    name: overrides.id,
    description: "desc",
    difficulty: "easy",
    whyItMatters: "matters",
    recommendation: "fix",
    fixSteps: ["step"],
    docsUrl: "https://example.com",
    summary: "summary",
    evidence: [],
    affectedUrls: [],
    checkedCount: 1,
    passedCount: overrides.status === "pass" ? 1 : 0,
    failedCount: overrides.status === "fail" ? 1 : 0,
    ...overrides,
  };
}

describe("Scoring methodology & report comparison", () => {
  it("excludes unknown rules from category denominators and computes coverage", () => {
    const rules: RuleResult[] = [
      makeRule({ id: "seo-1", category: "seo", severity: "critical", status: "pass" }),
      makeRule({ id: "seo-2", category: "seo", severity: "medium", status: "fail" }),
      makeRule({
        id: "a11y-1",
        category: "accessibility",
        severity: "critical",
        status: "unknown",
      }),
    ];

    const score = calculateScoreBreakdown(rules);
    // SEO: 18 / (18 + 5) = 78.26 -> 78
    expect(score.categories.seo.score).toBe(78);
    expect(score.categories.accessibility.score).toBeNull();
    expect(score.overall).toBe(78);
    expect(score.coveragePercent).toBe(67);
    expect(score.countsByStatus).toEqual({ pass: 1, fail: 1, unknown: 1, not_applicable: 0 });
  });

  it("compares baseline and current reports accurately", () => {
    const baseRules = [
      makeRule({ id: "r1", category: "seo", severity: "high", status: "fail" }),
      makeRule({ id: "r2", category: "seo", severity: "medium", status: "pass" }),
    ];
    const curRules = [
      makeRule({ id: "r1", category: "seo", severity: "high", status: "pass" }),
      makeRule({ id: "r2", category: "seo", severity: "medium", status: "fail" }),
    ];

    const base = {
      id: "b1",
      targetUrl: "https://store.example.com",
      createdAt: "2026-12-01T00:00:00Z",
      score: calculateScoreBreakdown(baseRules),
      rules: baseRules,
    } as unknown as AuditReport;

    const cur = {
      id: "c1",
      targetUrl: "https://store.example.com",
      createdAt: "2026-12-10T00:00:00Z",
      score: calculateScoreBreakdown(curRules),
      rules: curRules,
    } as unknown as AuditReport;

    const diff = compareReports(base, cur);
    expect(diff.newlyPassed.map((r) => r.id)).toEqual(["r1"]);
    expect(diff.newlyFailed.map((r) => r.id)).toEqual(["r2"]);
    expect(diff.overallDelta).toBeGreaterThan(0);
  });
});
