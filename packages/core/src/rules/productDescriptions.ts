import type { EvidenceItem } from "@shopaudit/shared";
import type { AuditContext, ParsedPage } from "../crawl/types.js";
import { htmlPages } from "./storefrontMetadata.js";
import type { RuleEvaluation } from "./types.js";

// Localized paths may serve different copy. Collection URLs and variant query
// parameters can address the same product within a locale, so group those.
function identity(page: ParsedPage) {
  const url = new URL(page.finalUrl);
  const route = /^(.*?)(?:\/collections\/[^/]+)?\/products\/([^/]+)\/?$/i.exec(url.pathname);
  return route ? ([url.origin + route[1], route[2]] as const) : null;
}

export function evaluateProductDescriptions(ctx: AuditContext): RuleEvaluation {
  const pages = htmlPages(ctx.pages);
  const candidates = ctx.pages.filter((p) => p.pageType === "product");
  if (!candidates.length && pages.length)
    return { status: "not_applicable", summary: "No product pages were sampled." };

  type Copy = { url: string; words: number };
  const groups = new Map<string, { market: string; copy: Map<string, Copy> }>();
  for (const page of pages) {
    if (page.pageType !== "product") continue;
    const product = identity(page);
    if (!product) continue;
    const [market] = product;
    const key = JSON.stringify(product);
    const group = groups.get(key) ?? { market, copy: new Map<string, Copy>() };
    groups.set(key, group);
    const text = page.productDescriptionText?.toLowerCase();
    const words = page.productDescriptionWordCount;
    if (text && words != null && !group.copy.has(text)) {
      group.copy.set(text, { url: page.finalUrl, words });
    }
  }

  const evidence: EvidenceItem[] = [];
  const failed = new Set<string>();
  const byCopy = new Map<string, { key: string; url: string }[]>();
  let checked = 0;
  const fail = (key: string, item: EvidenceItem) => {
    failed.add(key);
    evidence.push(item);
  };

  for (const [key, group] of groups) {
    // Don't pick a winner when observed aliases disagree on the copy.
    if (group.copy.size !== 1) continue;
    checked++;
    const [[text, { url, words }]] = group.copy;
    if (words < 40)
      fail(key, {
        url,
        value: words,
        detail:
          "Product description is thin (" +
          words +
          " words detected in the sampled HTML; at least 40 recommended).",
      });
    if (text.length > 20) {
      const copyKey = JSON.stringify([group.market, text]);
      const others = byCopy.get(copyKey) ?? [];
      others.push({ key, url });
      byCopy.set(copyKey, others);
    }
  }
  for (const copies of byCopy.values()) {
    if (copies.length <= 1) continue;
    for (const { key, url } of copies)
      fail(key, {
        url,
        detail:
          "Identical product description detected across " +
          copies.length +
          " distinct products in the same storefront locale.",
      });
  }

  const hasUnknown =
    checked < groups.size || candidates.some((p) => !pages.includes(p) || !identity(p));
  const unknownReason =
    "Some product copy was not identifiable or disagreed across URLs for the same product in the sampled HTML. Review the storefront page manually.";
  if (!checked || (!failed.size && hasUnknown))
    return {
      status: "unknown",
      summary: checked
        ? "The measured descriptions passed, but not all sampled product copy could be verified."
        : "No unambiguous product descriptions were identifiable in the sampled storefront HTML.",
      unknownReason,
      manualReviewRequired: true,
      ...(checked ? { checkedCount: checked, passedCount: checked, failedCount: 0 } : {}),
    };
  return {
    status: failed.size ? "fail" : "pass",
    checkedCount: checked,
    passedCount: checked - failed.size,
    failedCount: failed.size,
    summary: failed.size
      ? "Found description-quality findings for " +
        failed.size +
        " of " +
        checked +
        " measured product(s)." +
        (hasUnknown ? " Other sampled product copy needs manual review." : "")
      : "All " +
        checked +
        " measured product(s) have distinct, substantive descriptions in the sampled HTML.",
    manualReviewRequired: Boolean(failed.size),
    evidence,
  };
}
