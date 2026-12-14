import type { EvidenceItem, RuleMetadata, RuleResult, RuleStatus } from "@shopaudit/shared";
import type { AuditContext } from "../crawl/types.js";

export interface RuleEvaluation {
  status: RuleStatus;
  summary: string;
  evidence?: EvidenceItem[];
  checkedCount?: number;
  passedCount?: number;
  failedCount?: number;
  passRatio?: number;
  unknownReason?: string;
  manualReviewRequired?: boolean;
}

export interface AuditRule extends RuleMetadata {
  evaluate(ctx: AuditContext): Promise<RuleEvaluation> | RuleEvaluation;
}

export function buildRuleResult(rule: AuditRule, evalResult: RuleEvaluation): RuleResult {
  const evidence = evalResult.evidence ?? [];
  const affectedUrls = Array.from(new Set(evidence.map((e) => e.url)));
  const checkedCount = evalResult.checkedCount ?? 0;
  const passedCount = evalResult.passedCount ?? (evalResult.status === "pass" ? checkedCount : 0);
  const failedCount =
    evalResult.failedCount ?? (evalResult.status === "fail" ? evidence.length : 0);

  const measured = evalResult.status === "pass" || evalResult.status === "fail";
  let passRatio = measured ? evalResult.passRatio : undefined;
  if (passRatio === undefined && checkedCount > 0 && measured) {
    passRatio = passedCount / checkedCount;
  }

  return {
    id: rule.id,
    name: rule.name,
    assessment: rule.assessment ?? "recommendation",
    category: rule.category,
    description: rule.description,
    severity: rule.severity,
    difficulty: rule.difficulty,
    whyItMatters: rule.whyItMatters,
    recommendation: rule.recommendation,
    fixSteps: rule.fixSteps,
    shopifyFixSteps: rule.shopifyFixSteps,
    docsUrl: rule.docsUrl,
    manualReviewNote: rule.manualReviewNote,
    status: evalResult.status,
    passRatio,
    summary: evalResult.summary,
    evidence,
    affectedUrls,
    checkedCount,
    passedCount,
    failedCount,
    unknownReason: evalResult.unknownReason,
    manualReviewRequired: evalResult.manualReviewRequired,
  };
}
