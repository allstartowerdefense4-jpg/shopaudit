import type {
  AuditCategory,
  AuditComparison,
  AuditReport,
  CategoryScore,
  RuleResult,
  RuleSeverity,
  RuleStatus,
  ScoreBreakdown,
} from "./types.js";

export const SCORING_METHODOLOGY_VERSION = "1.0.0";

export const SEVERITY_WEIGHTS: Record<RuleSeverity, number> = {
  critical: 18,
  high: 10,
  medium: 5,
  low: 2,
};

export const CATEGORY_WEIGHTS: Record<AuditCategory, number> = {
  seo: 0.3,
  shopify: 0.3,
  performance: 0.2,
  accessibility: 0.2,
};

export const CATEGORY_LABELS: Record<AuditCategory, string> = {
  seo: "SEO",
  shopify: "Shopify Best Practices",
  performance: "Performance",
  accessibility: "Accessibility",
};

const ALL_CATEGORIES: AuditCategory[] = ["seo", "shopify", "performance", "accessibility"];

/**
 * Computes transparent, deterministic category and overall scores.
 * Rules with status === "unknown" are excluded from the denominator so unmeasured
 * checks neither inflate nor penalize the score; coveragePercent surfaces this.
 */
export function calculateScoreBreakdown(rules: RuleResult[]): ScoreBreakdown {
  const categories = {} as Record<AuditCategory, CategoryScore>;
  const countsBySeverity: Record<RuleSeverity, number> = {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
  };
  const countsByStatus: Record<RuleStatus, number> = {
    pass: 0,
    fail: 0,
    unknown: 0,
  };

  for (const rule of rules) {
    countsByStatus[rule.status] += 1;
    if (rule.status === "fail") {
      countsBySeverity[rule.severity] += 1;
    }
  }

  for (const cat of ALL_CATEGORIES) {
    const catRules = rules.filter((r) => r.category === cat);
    let maxPossibleWeight = 0;
    let earnedWeight = 0;
    let passedRules = 0;
    let failedRules = 0;
    let unknownRules = 0;

    for (const rule of catRules) {
      if (rule.status === "unknown") {
        unknownRules += 1;
        continue;
      }
      const weight = SEVERITY_WEIGHTS[rule.severity];
      maxPossibleWeight += weight;

      if (rule.status === "pass") {
        passedRules += 1;
        earnedWeight += weight;
      } else {
        failedRules += 1;
        const ratio =
          typeof rule.passRatio === "number"
            ? Math.max(0, Math.min(1, rule.passRatio))
            : 0;
        // Partial credit up to 0.75 for partially passing multi-page rules so fixing pages visibly helps,
        // while keeping a full pass distinct at 1.0.
        earnedWeight += weight * Math.min(0.75, ratio);
      }
    }

    const evaluatedRules = passedRules + failedRules;
    const score =
      maxPossibleWeight > 0 ? Math.round((earnedWeight / maxPossibleWeight) * 100) : null;

    categories[cat] = {
      category: cat,
      label: CATEGORY_LABELS[cat],
      score,
      weight: CATEGORY_WEIGHTS[cat],
      evaluatedRules,
      passedRules,
      failedRules,
      unknownRules,
      maxPossibleWeight,
      earnedWeight: Number(earnedWeight.toFixed(2)),
    };
  }

  let activeCategoryWeightSum = 0;
  let weightedScoreSum = 0;
  for (const cat of ALL_CATEGORIES) {
    const cs = categories[cat];
    if (cs.score !== null) {
      activeCategoryWeightSum += cs.weight;
      weightedScoreSum += cs.score * cs.weight;
    }
  }

  const overall =
    activeCategoryWeightSum > 0 ? Math.round(weightedScoreSum / activeCategoryWeightSum) : null;

  const totalRules = rules.length;
  const evaluatedTotal = countsByStatus.pass + countsByStatus.fail;
  const coveragePercent =
    totalRules > 0 ? Math.round((evaluatedTotal / totalRules) * 100) : 0;

  return {
    overall,
    methodologyVersion: SCORING_METHODOLOGY_VERSION,
    formulaDescription:
      "Each rule is weighted by severity (Critical=18, High=10, Medium=5, Low=2). Unknown rules are excluded from denominators and reported via Coverage %. Category scores combine into the overall score (SEO 30%, Shopify 30%, Performance 20%, Accessibility 20%, re-normalized across evaluated categories).",
    categories,
    coveragePercent,
    countsBySeverity,
    countsByStatus,
  };
}

export function compareReports(baseline: AuditReport, current: AuditReport): AuditComparison {
  const baselineMap = new Map(baseline.rules.map((r) => [r.id, r]));
  const newlyPassed: RuleResult[] = [];
  const newlyFailed: RuleResult[] = [];
  const unchangedFailed: RuleResult[] = [];
  const persistentUnknown: RuleResult[] = [];

  for (const cur of current.rules) {
    const prev = baselineMap.get(cur.id);
    if (!prev) continue;
    if (prev.status === "fail" && cur.status === "pass") {
      newlyPassed.push(cur);
    } else if (prev.status !== "fail" && cur.status === "fail") {
      newlyFailed.push(cur);
    } else if (prev.status === "fail" && cur.status === "fail") {
      unchangedFailed.push(cur);
    } else if (prev.status === "unknown" && cur.status === "unknown") {
      persistentUnknown.push(cur);
    }
  }

  const categoryDeltas = {} as Record<AuditCategory, number | null>;
  for (const cat of ALL_CATEGORIES) {
    const bScore = baseline.score.categories[cat]?.score ?? null;
    const cScore = current.score.categories[cat]?.score ?? null;
    categoryDeltas[cat] = bScore !== null && cScore !== null ? cScore - bScore : null;
  }

  const overallDelta =
    baseline.score.overall !== null && current.score.overall !== null
      ? current.score.overall - baseline.score.overall
      : null;

  return {
    baselineId: baseline.id,
    currentId: current.id,
    targetUrl: current.targetUrl,
    baselineDate: baseline.createdAt,
    currentDate: current.createdAt,
    overallDelta,
    categoryDeltas,
    newlyPassed,
    newlyFailed,
    unchangedFailed,
    persistentUnknown,
  };
}
