import type { ManualCheckItem, RuleResult } from "@shopaudit/shared";
import type { AuditContext } from "../crawl/types.js";
import { accessibilityRules } from "./accessibility.js";
import { performanceRules } from "./performance.js";
import { semanticsRules } from "./semantics.js";
import { discoveryRules } from "./discovery.js";
import { catalogRules } from "./catalog.js";
import { budgetRules } from "./budgets.js";
import { seoRules } from "./seo.js";
import { shopifyRules } from "./shopify.js";
import {
  faviconRule,
  hreflangRule,
  htmlPayloadRule,
  twitterCardsRule,
} from "./storefrontMetadata.js";
import { buildRuleResult, type AuditRule } from "./types.js";

export const ALL_AUDIT_RULES: AuditRule[] = [
  ...seoRules,
  ...discoveryRules,
  twitterCardsRule,
  ...performanceRules,
  ...budgetRules,
  htmlPayloadRule,
  ...shopifyRules,
  ...catalogRules,
  faviconRule,
  hreflangRule,
  ...accessibilityRules,
  ...semanticsRules,
];

export async function runRule(ctx: AuditContext, rule: AuditRule): Promise<RuleResult> {
  try {
    const evaluation = await rule.evaluate(ctx);
    if (!["pass", "fail", "unknown", "not_applicable"].includes(evaluation.status)) {
      throw new TypeError("Invalid evaluation status");
    }
    const result = buildRuleResult(rule, evaluation);
    if (
      ![result.checkedCount, result.passedCount, result.failedCount].every(
        (value) => Number.isSafeInteger(value) && value >= 0,
      ) ||
      (result.checkedCount > 0 && result.passedCount + result.failedCount > result.checkedCount) ||
      (result.passRatio !== undefined &&
        (!Number.isFinite(result.passRatio) || result.passRatio < 0 || result.passRatio > 1))
    ) {
      throw new TypeError("Invalid rule counts");
    }
    return result;
  } catch {
    // Keep a failing extension isolated. Error messages can include secrets,
    // request bodies or stack paths and do not belong in an exported audit.
    return buildRuleResult(rule, {
      status: "unknown",
      summary: "Rule evaluation encountered an unexpected error.",
      unknownReason: "The rule could not produce a valid measurement.",
    });
  }
}

export async function runAllRules(
  ctx: AuditContext,
  rules: readonly AuditRule[] = ALL_AUDIT_RULES,
): Promise<RuleResult[]> {
  const results: RuleResult[] = [];
  for (const rule of rules) results.push(await runRule(ctx, rule));
  return results;
}

export function buildManualChecks(ctx: AuditContext): ManualCheckItem[] {
  const checks: ManualCheckItem[] = [
    {
      id: "manual-keyboard-checkout-drawers",
      category: "accessibility",
      title: "Keyboard navigation through navigation menus, cart drawer, and checkout",
      reason:
        "Automated DOM checks cannot verify whether modal focus traps, ESC-key dismissal, and visible focus outlines behave cleanly during real interactive flows.",
      howToVerify:
        "Press Tab / Shift+Tab from the top of the storefront, open a product variant selector, add an item to the cart drawer, and confirm focus moves logically and remains visible.",
      wcagRef: "WCAG 2.1.1 / 2.4.7",
    },
    {
      id: "manual-alt-text-meaningfulness",
      category: "accessibility",
      title: "Human review of image alt text accuracy",
      reason:
        "Automated tools check whether an alt attribute exists, not whether it meaningfully describes the product color, style, or promotional banner text.",
      howToVerify:
        "Review product and hero image alt text to verify it describes key visual details concisely without keyword stuffing.",
      wcagRef: "WCAG 1.1.1",
    },
    {
      id: "manual-screen-reader-dynamic",
      category: "accessibility",
      title: "Screen reader announcements for cart updates and form errors",
      reason:
        "Dynamic ARIA live regions (aria-live) for 'Added to cart' or inline validation errors require assistive technology testing.",
      howToVerify:
        "Test adding a product to cart and submitting an invalid newsletter/contact form using VoiceOver (macOS) or NVDA (Windows).",
      wcagRef: "WCAG 4.1.3",
    },
  ];

  // Append any axe-core "incomplete" items that explicitly require manual contrast/context review
  const seenAxe = new Set<string>();
  for (const m of ctx.playwright.metrics) {
    for (const inc of m.axeIncomplete) {
      if (seenAxe.has(inc.id)) continue;
      seenAxe.add(inc.id);
      checks.push({
        id: `manual-axe-${inc.id}`,
        category: "accessibility",
        title: `axe-core manual review: ${inc.help}`,
        reason: `${inc.description} (${inc.nodesCount} element(s) could not be conclusively verified automatically, e.g. text over background images/gradients).`,
        howToVerify: `Inspect elements flagged by "${inc.id}" on ${m.url} and verify contrast/semantics manually. Reference: ${inc.helpUrl}`,
        wcagRef: inc.id,
      });
    }
  }

  return checks;
}

export type { AuditRule, RuleEvaluation } from "./types.js";
