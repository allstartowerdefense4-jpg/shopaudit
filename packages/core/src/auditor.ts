import crypto from "node:crypto";
import {
  calculateScoreBreakdown,
  type AuditOptions,
  type AuditReport,
  type CrawlSummary,
  type PageSummary,
} from "@shopaudit/shared";
import { runPlaywrightAudit } from "./browser/playwrightRunner.js";
import { crawlStorefront } from "./crawl/crawler.js";
import { detectShopify } from "./crawl/shopify.js";
import { buildAuditInventory } from "./crawl/inventory.js";
import type { AuditContext } from "./crawl/types.js";
import { gatherCoreWebVitals } from "./integrations/pagespeed.js";
import { ALL_AUDIT_RULES, buildManualChecks, runAllRules, type AuditRule } from "./rules/index.js";

export const AUDIT_REPORT_VERSION = "0.2.0";

export interface CoreAuditOptions extends AuditOptions {
  /** Optional trusted local rule implementations. The HTTP API does not load custom code. */
  customRules?: readonly AuditRule[];
}

function selectRules(options: CoreAuditOptions): AuditRule[] {
  const rules = [...ALL_AUDIT_RULES, ...(options.customRules ?? [])];
  const ids = new Set<string>();
  for (const rule of rules) {
    if (!/^[a-z][a-z0-9-]{1,79}$/.test(rule.id) || ids.has(rule.id)) {
      throw new Error("Invalid or duplicate audit rule ID.");
    }
    ids.add(rule.id);
  }
  return options.categories?.length
    ? rules.filter((rule) => options.categories?.includes(rule.category))
    : rules;
}

/**
 * Runs a complete, end-to-end public Shopify storefront audit and returns
 * a structured, transparent AuditReport.
 */
export async function runStoreAudit(
  rawUrl: string,
  options: CoreAuditOptions = {},
): Promise<AuditReport> {
  options.signal?.throwIfAborted();
  const selectedRules = selectRules(options);
  const startedAt = new Date().toISOString();
  const crawl = await crawlStorefront(rawUrl, options);
  const crawlCompletedAt = new Date().toISOString();
  options.signal?.throwIfAborted();

  const homePage = crawl.pages[0];
  const shopify = homePage
    ? detectShopify(homePage, crawl.robots.rawText)
    : {
        isShopify: false,
        confidence: "none" as const,
        signals: [],
        shopDomain: new URL(crawl.finalUrl).hostname,
      };

  const useBrowser = options.useBrowser ?? true;
  let playwright = {
    used: false,
    skippedReason: "Browser analysis disabled via options.",
    metrics: [],
  } as Awaited<ReturnType<typeof runPlaywrightAudit>>;

  if (useBrowser && crawl.pages.length > 0) {
    options.onProgress?.({
      stage: "browser",
      message: "Running headless Chromium & axe-core accessibility scan",
    });
    const browserTargets: string[] = [crawl.finalUrl];
    const firstProduct = crawl.pages.find((p) => p.pageType === "product");
    if (firstProduct) browserTargets.push(firstProduct.finalUrl);
    playwright = await runPlaywrightAudit(
      browserTargets,
      options.requestTimeoutMs ?? 20_000,
      options.signal,
    );
  }

  const coreWebVitals = await gatherCoreWebVitals(
    crawl.finalUrl,
    playwright,
    options.pageSpeedApiKey,
    options.signal,
  );
  options.signal?.throwIfAborted();
  const crawlSummary: CrawlSummary = {
    startUrl: crawl.targetUrl,
    normalizedOrigin: crawl.origin,
    startedAt,
    completedAt: crawlCompletedAt,
    durationMs: crawl.durationMs,
    pagesCrawled: crawl.pages.length,
    pageLimit: crawl.pageLimit,
    robotsTxtFound: crawl.robots.found,
    robotsTxtAllowsCrawl: crawl.robotsAllowsHome,
    sitemapFound: crawl.sitemap.found,
    sitemapUrlsCount: crawl.sitemap.urls.length,
    playwrightUsed: playwright.used,
    playwrightSkippedReason: playwright.skippedReason,
    blockedOrSkippedUrls: crawl.blockedOrSkippedUrls,
  };

  const ctx: AuditContext = {
    targetUrl: crawl.targetUrl,
    finalUrl: crawl.finalUrl,
    origin: crawl.origin,
    shopify,
    robots: crawl.robots,
    sitemap: crawl.sitemap,
    pages: crawl.pages,
    internalLinkChecks: crawl.internalLinkChecks,
    imageAssetChecks: crawl.imageAssetChecks,
    playwright,
    coreWebVitals,
    crawlSummary,
  };

  options.onProgress?.({
    stage: "evaluating",
    message: "Evaluating SEO, Performance, Shopify, and Accessibility rules",
  });

  const rules = await runAllRules(ctx, selectedRules);
  options.signal?.throwIfAborted();
  options.onProgress?.({
    stage: "reporting",
    message: "Calculating scores and preparing the audit report",
  });
  const score = calculateScoreBreakdown(rules);
  const manualChecks = buildManualChecks(ctx);

  const pages: PageSummary[] = crawl.pages.map((p) => ({
    url: p.url,
    finalUrl: p.finalUrl,
    pageType: p.pageType,
    statusCode: p.statusCode,
    title: p.title ?? undefined,
    loadTimeMs: p.loadTimeMs,
    htmlBytes: p.htmlBytes,
    imageCount: p.images.length,
    thirdPartyScripts: p.scripts.filter((s) => s.isThirdParty).length,
  }));

  const limitations: string[] = [
    `Crawl is intentionally bounded to up to ${crawlSummary.pageLimit} representative pages (home, products, collections, policies) to respect storefront bandwidth.`,
    "Only publicly accessible storefront pages are analyzed; password-protected previews, checkout flows, and Shopify Admin settings are never accessed.",
    "Automated accessibility rules (including axe-core) catch structural and measurable WCAG issues, not subjective usability or screen-reader flow quality.",
  ];
  if (!crawl.robotsAllowsHome) {
    limitations.unshift(
      "The store's robots.txt disallows crawling the storefront root, so HTML and browser checks were skipped out of respect for robots.txt.",
    );
  }
  if (!playwright.used && playwright.skippedReason) {
    limitations.push(`Browser checks skipped: ${playwright.skippedReason}`);
  }
  if (coreWebVitals.source === "unavailable") {
    limitations.push(
      "Core Web Vitals (LCP, CLS, TTFB) were not measured because neither Chromium nor a Google PageSpeed Insights API key was available.",
    );
  }

  const report: AuditReport = {
    version: AUDIT_REPORT_VERSION,
    id: crypto.randomUUID(),
    targetUrl: crawl.targetUrl,
    finalUrl: crawl.finalUrl,
    createdAt: new Date().toISOString(),
    shopify,
    crawl: crawlSummary,
    score,
    rules,
    manualChecks,
    pages,
    coreWebVitals,
    resourceTotals: playwright.metrics.flatMap((page) =>
      page.resourceTotals ? [page.resourceTotals] : [],
    ),
    inventory: buildAuditInventory(crawl, rules),
    limitations,
  };
  options.onProgress?.({ stage: "complete", message: "Audit complete" });
  return report;
}
