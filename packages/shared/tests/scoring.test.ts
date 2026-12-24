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

describe("previously affected pages in newly passing rules", () => {
  const A = "https://example.test/products/canvas-tote",
    B = "https://example.test/products/b";
  const rule = makeRule({
    id: "shopify-product-schema",
    category: "shopify",
    severity: "high",
    status: "fail",
    affectedUrls: [A],
    summary: "Missing offers.availability",
  });
  const base = {
    id: "old",
    rules: [rule],
    score: calculateScoreBreakdown([rule]),
    pages: [{ url: A, finalUrl: A }],
  } as AuditReport;
  function compare(
    pages: Array<{ url: string; finalUrl: string }>,
    affectedUrls: unknown = [A],
    status: RuleResult["status"] = "pass",
  ) {
    const current = {
      ...base,
      rules: [
        { ...rule, status, checkedCount: 1, passedCount: 1, failedCount: 0, affectedUrls: [] },
      ],
      pages,
    } as AuditReport;
    return compareReports(
      { ...base, rules: [{ ...rule, affectedUrls: affectedUrls as string[] }] },
      current,
    );
  }
  it.each([
    ["other product", B, B, "not_listed"],
    ["redirect home", A, "https://example.test/", "redirected"],
    ["requested alias ends at original", B, A, "listed"],
    ["same sample", A, A, "listed"],
    ["different variant", A + "?variant=2", A + "?variant=2", "not_listed"],
  ])("records inventory, never proof of repair: %s", (_label, url, finalUrl, sample) => {
    const result = compare([{ url, finalUrl }]);
    expect(result.newlyPassed.map((r) => r.id)).toEqual([rule.id]);
    expect(result.pageRechecks).toEqual([{ ruleId: rule.id, url: A, sample }]);
    expect(result.warnings?.join(" ")).toContain("not verified");
  });
  it("tracks old URLs separately with partial coverage, duplicates and invalid identities", () => {
    const result = compare(
      [{ url: B, finalUrl: B }],
      [A, B, A, "not a URL", "https://user:secret@example.test/"],
    );
    expect(result.pageRechecks).toEqual([
      { ruleId: rule.id, url: A, sample: "not_listed" },
      { ruleId: rule.id, url: B, sample: "listed" },
      { ruleId: rule.id, url: null, sample: "unknown" },
    ]);
  });
  it("keeps legacy inventories and missing/malformed URL lists unknown", () => {
    expect(compare([]).pageRechecks?.[0].sample).toBe("unknown");
    for (const value of [[], null, "legacy"])
      expect(compare([], value).pageRechecks).toEqual([
        { ruleId: rule.id, url: null, sample: "unknown" },
      ]);
  });
  it("does not turn an unavailable, inapplicable or removed rule into a repair", () => {
    for (const status of ["unknown", "not_applicable"] as const)
      expect(compare([], [A], status).pageRechecks).toEqual([]);
    const changed = compareReports(base, { ...base, rules: [] });
    expect(changed.newlyPassed).toEqual([]);
    expect(changed.pageRechecks).toEqual([]);
    expect(changed.warnings?.join(" ")).toContain("rule set changed");
  });
});
