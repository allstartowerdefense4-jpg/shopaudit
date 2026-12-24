import type {
  AuditCategory,
  AuditComparison,
  AuditReport,
  CategoryScore,
  PageRecheck,
  RuleResult,
  RuleSeverity,
  RuleStatus,
  ScoreBreakdown,
} from "./types.js";

export const SCORING_METHODOLOGY_VERSION = "1.1.0";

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
    not_applicable: 0,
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
    let notApplicableRules = 0;

    for (const rule of catRules) {
      if (rule.status === "unknown") {
        unknownRules += 1;
        continue;
      }
      if (rule.status === "not_applicable") {
        notApplicableRules += 1;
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
          typeof rule.passRatio === "number" ? Math.max(0, Math.min(1, rule.passRatio)) : 0;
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
      notApplicableRules,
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

  const totalRules = rules.length - countsByStatus.not_applicable;
  const evaluatedTotal = countsByStatus.pass + countsByStatus.fail;
  const coveragePercent = totalRules > 0 ? Math.round((evaluatedTotal / totalRules) * 100) : 0;

  return {
    overall,
    methodologyVersion: SCORING_METHODOLOGY_VERSION,
    formulaDescription:
      "Each rule is weighted by severity (Critical=18, High=10, Medium=5, Low=2). Unknown and not-applicable rules are excluded from score denominators. Coverage measures evaluated applicable rules; unknown rules remain in its denominator. Category scores combine into the overall score (SEO 30%, Shopify 30%, Performance 20%, Accessibility 20%, re-normalized across evaluated categories).",
    categories,
    coveragePercent,
    countsBySeverity,
    countsByStatus,
  };
}

export const RECHECK_NOTICE =
  "A rule now passes in the sample. Repairs on previously affected pages are not verified.";
export const SAMPLE_LABELS: Record<PageRecheck["sample"], string> = {
  listed: "Listed in the new sample; rule result for this page is unknown",
  redirected: "Redirected to a different URL in the new sample",
  not_listed: "Not listed in the new page sample",
  unknown: "Page or sample identity unavailable",
};

function reportUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const u = new URL(value);
    return /^https?:$/.test(u.protocol) && !u.username && !u.password ? u.href : null;
  } catch {
    return null;
  }
}

export function compareReports(baseline: AuditReport, current: AuditReport): AuditComparison {
  const baselineMap = new Map(baseline.rules.map((r) => [r.id, r]));
  const newlyPassed: RuleResult[] = [];
  const newlyFailed: RuleResult[] = [];
  const unchangedFailed: RuleResult[] = [];
  const persistentUnknown: RuleResult[] = [];

  const pageRechecks: PageRecheck[] = [];
  const finals = new Set<string>(),
    redirected = new Set<string>();
  let completeInventory = Boolean(current.pages?.length);
  for (const page of current.pages ?? []) {
    const final = reportUrl(page.finalUrl),
      requested = reportUrl(page.url);
    if (final) finals.add(final);
    else completeInventory = false;
    if (requested && final && requested !== final) redirected.add(requested);
  }

  for (const cur of current.rules) {
    const prev = baselineMap.get(cur.id);
    if (!prev) continue;
    if (prev.status === "fail" && cur.status === "pass") {
      newlyPassed.push(cur);
      const affected = new Set(
        (Array.isArray(prev.affectedUrls) ? prev.affectedUrls : []).map(reportUrl),
      );
      if (!affected.size) affected.add(null);
      for (const url of affected) {
        const sample = !url
          ? "unknown"
          : finals.has(url)
            ? "listed"
            : redirected.has(url)
              ? "redirected"
              : completeInventory
                ? "not_listed"
                : "unknown";
        pageRechecks.push({ ruleId: cur.id, url, sample });
      }
    } else if (prev.status !== "fail" && cur.status === "fail") {
      newlyFailed.push(cur);
    } else if (prev.status === "fail" && cur.status === "fail") {
      unchangedFailed.push(cur);
    } else if (prev.status === "unknown" && cur.status === "unknown") {
      persistentUnknown.push(cur);
    }
  }

  const warnings: string[] = [];
  if (pageRechecks.length) warnings.push(RECHECK_NOTICE);
  if (
    baselineMap.size !== current.rules.length ||
    current.rules.some((r) => !baselineMap.has(r.id))
  )
    warnings.push("The rule set changed. Only shared checks can be compared.");
  const sameMethod = baseline.score.methodologyVersion === current.score.methodologyVersion;
  if (!sameMethod)
    warnings.push("Scoring methodology differs; numerical score deltas are unavailable.");
  const sample = (report: AuditReport) =>
    (report.pages ?? [])
      .map((p) => p.finalUrl)
      .sort()
      .join("\n");
  if (sample(baseline) !== sample(current)) warnings.push("The audits sampled different pages.");
  if (baseline.coreWebVitals?.source !== current.coreWebVitals?.source)
    warnings.push("Performance measurements use different sources.");
  const categoryDeltas = {} as Record<AuditCategory, number | null>;
  for (const cat of ALL_CATEGORIES) {
    const bScore = baseline.score.categories[cat]?.score ?? null;
    const cScore = current.score.categories[cat]?.score ?? null;
    categoryDeltas[cat] = sameMethod && bScore !== null && cScore !== null ? cScore - bScore : null;
  }

  const overallDelta =
    sameMethod && baseline.score.overall !== null && current.score.overall !== null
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
    pageRechecks,
    newlyFailed,
    unchangedFailed,
    persistentUnknown,
    warnings,
    coverageDelta: current.score.coveragePercent - baseline.score.coveragePercent,
  };
}
