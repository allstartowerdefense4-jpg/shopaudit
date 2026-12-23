import type { AuditReport, RuleResult } from "@shopaudit/shared";
import { TICKET_RULE_IDS } from "./ticketRuleIds";

const registered = new Set<string>(TICKET_RULE_IDS);
const statuses = new Set(["pass", "fail", "unknown", "not_applicable"]);
const pageTypes = new Set(["home", "product", "collection", "policy", "page", "other"]);

// Never serialize the report or interpolate report text. Imported reports are
// untrusted, including version, URLs, evidence, names, and arbitrary rule IDs.
export function buildTesterTicket(report: AuditReport, rule: RuleResult): string | null {
  if (!registered.has(rule.id) || !statuses.has(rule.status)) return null;
  const affected = new Set(rule.affectedUrls);
  const matchedTypes = new Set(
    report.pages
      .filter((page) => affected.has(page.url) || affected.has(page.finalUrl))
      .map((page) => (pageTypes.has(page.pageType) ? page.pageType : "unknown")),
  );
  const pageType =
    matchedTypes.size === 1 ? [...matchedTypes][0] : matchedTypes.size > 1 ? "mixed" : "unknown";
  const browser =
    report.crawl.playwrightUsed === true
      ? "used"
      : report.crawl.playwrightUsed === false
        ? "not used"
        : "unknown";
  // Neither a revision nor scan mode is recorded with trusted provenance.
  // A page budget is not proof of the mode; do not guess either value.
  const fixture =
    rule.id === "shopify-offer-prices"
      ? "Synthetic fixture: packages/core/tests/offer-price-comparison.test.ts"
      : "Synthetic fixture: not linked";
  return [
    "ShopAudit tester ticket",
    "Build revision: unknown",
    "Rule: " + rule.id,
    "Reported status: " + rule.status,
    "Affected page type: " + pageType,
    "Scan mode: unknown",
    "Browser check (reported): " + browser,
    fixture,
    "",
    "Reproduction steps (use a synthetic or authorized example):",
    "1. ",
    "2. ",
    "",
    "Expected result:",
    "",
    "Observed result:",
    "",
  ].join("\n");
}
