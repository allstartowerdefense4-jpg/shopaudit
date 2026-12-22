import type { RuleMetadata, EvidenceItem } from "@shopaudit/shared";
import type { AuditContext, ParsedPage } from "../crawl/types.js";
import { htmlPages } from "./storefrontMetadata.js";
import type { AuditRule } from "./types.js";

// Null excludes a page by design. Unknown means that a required measurement was
// unavailable, not that the store failed. Count a page once even with many issues.
export const UNMEASURED = Symbol("unmeasured");
type Verdict = string | undefined | null | typeof UNMEASURED;
type Check = (page: ParsedPage, context: AuditContext, pages: ParsedPage[]) => Verdict;
type Definition = Pick<
  Required<RuleMetadata>,
  | "id"
  | "name"
  | "category"
  | "assessment"
  | "description"
  | "severity"
  | "difficulty"
  | "whyItMatters"
  | "docsUrl"
> & {
  fix: string;
  shopify: string;
  selector?: string;
  manualReviewUnmeasured?: boolean;
  check: Check;
};

export function pageRule({
  check,
  selector,
  fix,
  shopify,
  manualReviewUnmeasured,
  ...metadata
}: Definition): AuditRule {
  return {
    ...metadata,
    recommendation: fix,
    fixSteps: [
      selector
        ? `Inspect ${selector} in the affected page source.`
        : "Open the affected URL and compare its source with the reported evidence.",
      fix,
      "Recheck the affected URLs in a fresh audit.",
    ],
    shopifyFixSteps: [shopify],
    evaluate(context) {
      const pages = htmlPages(context.pages);
      const evidence: EvidenceItem[] = [];
      let checked = 0;
      let unmeasured = 0;
      for (const page of pages) {
        const detail = check(page, context, pages);
        if (detail === null) continue;
        if (detail === UNMEASURED) {
          unmeasured++;
          continue;
        }
        checked++;
        if (detail) evidence.push({ url: page.finalUrl, selector, detail });
      }
      if (!pages.length || (!checked && unmeasured)) {
        const reason = pages.length
          ? "Required evidence was unavailable in the sample."
          : "No successful HTML pages were crawled.";
        return {
          status: "unknown",
          summary: reason,
          unknownReason: reason,
          manualReviewRequired: manualReviewUnmeasured || undefined,
        };
      }
      if (!checked)
        return {
          status: "not_applicable",
          summary: "No applicable pages or elements in this sample.",
        };
      const passed = checked - evidence.length;
      return {
        status: evidence.length
          ? "fail"
          : unmeasured && manualReviewUnmeasured
            ? "unknown"
            : "pass",
        summary:
          `${passed} of ${checked} applicable page(s) passed.` +
          (unmeasured ? ` ${unmeasured} unmeasured page(s) excluded.` : ""),
        checkedCount: checked,
        passedCount: passed,
        failedCount: evidence.length,
        manualReviewRequired: Boolean(
          (unmeasured && manualReviewUnmeasured) ||
          (evidence.length && metadata.assessment === "heuristic"),
        ),
        unknownReason:
          !evidence.length && unmeasured && manualReviewUnmeasured
            ? "Some applicable pages require manual review."
            : undefined,
        evidence,
      };
    },
  };
}
