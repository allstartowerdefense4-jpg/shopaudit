import type { EvidenceItem } from "@shopaudit/shared";
import { stripHashAndTracking } from "../crawl/linkUrl.js";
import type { AuditContext, InternalLinkCheck } from "../crawl/types.js";
import { htmlPages } from "./storefrontMetadata.js";
import type { RuleEvaluation } from "./types.js";

const policies = [
  { name: "Privacy", title: /^privacy (policy|notice)$/, short: /^privacy$/ },
  {
    name: "Refund / Return",
    title: /^(refunds?|returns?) policy$/,
    short: /^(refunds?|returns?)$/,
  },
  { name: "Terms", title: /^terms (of (service|use)|(&|and) conditions)$/, short: /^(terms|tos)$/ },
  { name: "Shipping", title: /^shipping policy$/, short: /^shipping$/ },
];

// Match whole route segments, never a word inside a product handle, query or CTA.
function identifyPolicy(url: string, linkText = "") {
  const path = new URL(url).pathname.toLowerCase();
  const route = /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:(pages|policies)\/)?([^/]+)\/?$/.exec(path);
  if (!route) return;
  const slug = route[2].replace(/-/g, " ");
  const explicit = policies.find((policy) => policy.title.test(slug) || policy.short.test(slug));
  if (explicit) return explicit;
  if (!route[1] || /^(shipping|package) (protection|insurance)$/.test(slug)) return;
  const label = linkText.trim().toLowerCase();
  return policies.find((policy) => policy.title.test(label));
}

export function evaluatePolicyLinks(ctx: AuditContext): RuleEvaluation {
  const pages = htmlPages(ctx.pages);
  if (!pages.length)
    return {
      status: "unknown",
      summary: "No successful HTML pages to check for policy links.",
      unknownReason: "The sample contained no accessible HTML.",
      manualReviewRequired: true,
    };

  const responses = new Map<string, Pick<InternalLinkCheck, "status" | "finalUrl">>();
  for (const check of ctx.internalLinkChecks) responses.set(stripHashAndTracking(check.url), check);
  for (const page of ctx.pages) {
    const observed = { status: page.statusCode, finalUrl: page.finalUrl };
    responses.set(stripHashAndTracking(page.url), observed);
    const finalKey = stripHashAndTracking(page.finalUrl);
    if (!responses.has(finalKey)) responses.set(finalKey, observed);
  }

  // A guessed or sitemap-only destination is not evidence of a storefront link.
  const targets = new Map(policies.map((policy) => [policy, new Set<string>()]));
  for (const page of pages) {
    for (const link of page.links) {
      if (!link.isInternal) continue;
      const policy = identifyPolicy(link.resolvedUrl, link.text);
      if (policy) targets.get(policy)!.add(stripHashAndTracking(link.resolvedUrl));
    }
  }

  const evidence: EvidenceItem[] = [];
  let passed = 0;
  let failed = 0;
  for (const [policy, urls] of targets) {
    const { name } = policy;
    if (!urls.size) {
      failed++;
      evidence.push({
        url: ctx.finalUrl,
        detail: `No recognizable ${name} link in the sampled pages.`,
      });
      continue;
    }
    // One reachable alternative is enough. Broken duplicates belong to the link inventory.
    const links = [...urls];
    // A 200 for the homepage or another policy is not evidence for this policy.
    const reachedPolicy = links.some((url) => {
      const response = responses.get(url);
      if (response?.status !== 200 || !response.finalUrl) return false;
      const final = stripHashAndTracking(response.finalUrl);
      return (
        urls.has(final) ||
        (new URL(final).origin === new URL(url).origin && identifyPolicy(final) === policy)
      );
    });
    if (reachedPolicy) {
      passed++;
      continue;
    }
    const isBroken = (url: string) => [404, 410].includes(responses.get(url)?.status ?? 0);
    const broken = links.find(isBroken);
    const unverified = links.find((url) => !isBroken(url));
    if (broken) {
      evidence.push({
        url: broken,
        detail: `${name} link returned HTTP ${responses.get(broken)?.status}.`,
      });
    }
    if (unverified) {
      const response = responses.get(unverified);
      const redirected =
        response?.status === 200 &&
        response.finalUrl &&
        stripHashAndTracking(response.finalUrl) !== unverified;
      evidence.push({
        url: unverified,
        detail: redirected
          ? `${name} link redirected to a destination not verified as this policy. Open it manually.`
          : `${name} link found, destination not verified. Open it manually.`,
      });
    } else {
      // Only count the policy type as broken if every recognized target is gone.
      failed++;
    }
  }

  const pending = policies.length - passed - failed;
  return {
    status: failed ? "fail" : pending ? "unknown" : "pass",
    checkedCount: passed + failed,
    passedCount: passed,
    failedCount: failed,
    summary: `${passed} of ${policies.length} policy types have a reachable link; ${failed} missing from the sample or broken; ${pending} not verified.`,
    unknownReason:
      pending && !failed
        ? "The sampled responses did not confirm all linked policy destinations."
        : undefined,
    manualReviewRequired: pending > 0 || failed > 0,
    evidence,
  };
}
