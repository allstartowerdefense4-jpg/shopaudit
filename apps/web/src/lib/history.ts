import type { AuditReport } from "@shopaudit/shared";
import { z } from "zod";

const STORAGE_KEY = "shopaudit.local_history.v1";
export const MAX_STORED_REPORTS = 15;
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

// Project imported files onto the report schema before storing, displaying or
// exporting. Unknown properties (including unrequested credentials) are stripped.
const text = z.string();
const id = text.min(1).max(256);
const count = z.number().int().nonnegative();
const date = text.refine((value) => Number.isFinite(Date.parse(value)));
const url = text.max(8192).refine((value) => {
  try {
    const parsed = new URL(value);
    return ["https:", "http:"].includes(parsed.protocol) && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
});
const category = z.enum(["seo", "performance", "shopify", "accessibility"]);
const percent = z.number().min(0).max(100);
const score = percent.nullable();
const categoryScore = z.object({
  category,
  label: text,
  score,
  weight: z.number(),
  evaluatedRules: count,
  passedRules: count,
  failedRules: count,
  unknownRules: count,
  notApplicableRules: count.optional(),
  maxPossibleWeight: z.number(),
  earnedWeight: z.number(),
});
const rule = z.object({
  id,
  name: text,
  category,
  description: text,
  severity: z.enum(["critical", "high", "medium", "low"]),
  difficulty: z.enum(["easy", "moderate", "hard"]),
  assessment: z.enum(["confirmed", "heuristic", "recommendation"]).optional(),
  whyItMatters: text,
  recommendation: text,
  fixSteps: z.array(text),
  shopifyFixSteps: z.array(text).optional(),
  docsUrl: url,
  manualReviewNote: text.optional(),
  status: z.enum(["pass", "fail", "unknown", "not_applicable"]),
  passRatio: z.number().optional(),
  summary: text,
  evidence: z.array(
    z.object({
      url: text,
      element: text.optional(),
      selector: text.optional(),
      detail: text,
      value: z.union([text, z.number()]).optional(),
    }),
  ),
  affectedUrls: z.array(text),
  checkedCount: count,
  passedCount: count,
  failedCount: count,
  unknownReason: text.optional(),
  manualReviewRequired: z.boolean().optional(),
});
const metric = z.number().optional();
export const AuditReportSchema: z.ZodType<AuditReport> = z.object({
  id,
  version: text,
  targetUrl: url,
  finalUrl: url,
  createdAt: date,
  shopify: z.object({
    isShopify: z.boolean(),
    confidence: z.enum(["high", "medium", "low", "none"]),
    signals: z.array(text),
    themeName: text.optional(),
    shopDomain: text.optional(),
    myshopifyDomain: text.optional(),
    currency: text.optional(),
  }),
  crawl: z.object({
    startUrl: url,
    normalizedOrigin: url,
    startedAt: date,
    completedAt: date,
    durationMs: z.number().nonnegative(),
    pagesCrawled: count,
    pageLimit: count,
    robotsTxtFound: z.boolean(),
    robotsTxtAllowsCrawl: z.boolean(),
    sitemapFound: z.boolean(),
    sitemapUrlsCount: count,
    playwrightUsed: z.boolean(),
    playwrightSkippedReason: text.optional(),
    blockedOrSkippedUrls: z.array(z.object({ url: text, reason: text })),
  }),
  score: z.object({
    overall: score,
    methodologyVersion: text,
    formulaDescription: text,
    categories: z.object({
      seo: categoryScore,
      shopify: categoryScore,
      performance: categoryScore,
      accessibility: categoryScore,
    }),
    coveragePercent: percent,
    countsBySeverity: z.object({ critical: count, high: count, medium: count, low: count }),
    countsByStatus: z.object({
      pass: count,
      fail: count,
      unknown: count,
      not_applicable: count.optional(),
    }),
  }),
  rules: z
    .array(rule)
    .max(1000)
    .refine((rules) => new Set(rules.map((r) => r.id)).size === rules.length),
  pages: z
    .array(
      z.object({
        url: text,
        finalUrl: url,
        pageType: z.enum(["home", "product", "collection", "policy", "page", "other"]),
        statusCode: count,
        title: text.optional(),
        loadTimeMs: z.number(),
        htmlBytes: count,
        imageCount: count,
        thirdPartyScripts: count,
      }),
    )
    .max(1000),
  manualChecks: z.array(
    z.object({
      id,
      category,
      title: text,
      reason: text,
      howToVerify: text,
      wcagRef: text.optional(),
    }),
  ),
  coreWebVitals: z.object({
    source: z.enum(["pagespeed_insights", "playwright_timing", "unavailable"]),
    lcpMs: metric,
    cls: metric,
    inpMs: metric,
    fcpMs: metric,
    ttfbMs: metric,
    speedIndexMs: metric,
    performanceScore: metric,
    field: z
      .object({ scope: z.enum(["page", "origin"]), lcpMs: metric, cls: metric, inpMs: metric })
      .optional(),
    note: text.optional(),
  }),
  inventory: z
    .object({
      previewPages: z
        .array(
          z.object({
            url: text,
            title: text.nullable(),
            description: text.nullable(),
            socialTitle: text.nullable(),
            socialDescription: text.nullable(),
            socialImage: text.nullable(),
          }),
        )
        .optional(),
      products: z.array(
        z.object({
          url: text,
          title: text.nullable(),
          imageCount: count,
          descriptionWords: count.nullable(),
          findings: z.array(
            z.object({ id, name: text, severity: z.enum(["low", "medium", "high", "critical"]) }),
          ),
        }),
      ),
      images: z.array(
        z.object({
          url: text,
          pages: z.array(text),
          width: text.nullable(),
          height: text.nullable(),
          loading: text.nullable(),
          missingAlt: z.boolean(),
          bytes: count.nullable(),
          format: text.nullable(),
        }),
      ),
      brokenLinks: z.array(z.object({ url: text, sourceUrl: text, status: count })),
    })
    .optional(),
  resourceTotals: z
    .array(
      z.object({
        pageUrl: text,
        observedRequests: count,
        measuredRequests: count,
        measuredTransferBytes: count.nullable(),
        thirdPartyMeasuredBytes: count.nullable(),
        byType: z.object({
          document: count,
          script: count,
          style: count,
          image: count,
          font: count,
          other: count,
        }),
      }),
    )
    .optional(),
  limitations: z.array(text),
});

const entry = z.object({
  report: AuditReportSchema,
  name: text.max(90).optional(),
  completed: z.array(id).max(1000).optional(),
});
export type HistoryEntry = z.infer<typeof entry>;
export type AuditHistory = HistoryEntry[];
const entries = z.array(entry).min(1).max(MAX_STORED_REPORTS);

function parseEntry(value: unknown): HistoryEntry {
  // Legacy storage is an array of bare reports; JSON exports are bare reports too.
  return value && typeof value === "object" && "report" in value
    ? entry.parse(value)
    : { report: AuditReportSchema.parse(value) };
}

export function parseImport(contents: string): AuditHistory {
  try {
    const data: unknown = JSON.parse(contents);
    const values = Array.isArray(data) ? data : [data];
    if (values.length > MAX_STORED_REPORTS) throw new Error();
    const parsed = entries.parse(values.map(parseEntry));
    if (new Set(parsed.map((h) => h.report.id)).size !== parsed.length) throw new Error();
    return parsed;
  } catch {
    throw new Error(
      "Choose a valid ShopAudit JSON report or history backup. Nothing was imported.",
    );
  }
}

export function loadAuditHistory(): AuditHistory {
  if (typeof window === "undefined") return [];
  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (!raw || raw === "[]") return [];
  return parseImport(raw);
}

export function saveAuditHistory(next: AuditHistory): void {
  if (next.length > MAX_STORED_REPORTS)
    throw new Error(
      "History is full. Export a backup and remove older reports before importing more.",
    );
  if (next.length) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  else window.localStorage.removeItem(STORAGE_KEY);
}

export function mergeHistory(existing: AuditHistory, incoming: AuditHistory): AuditHistory {
  const ids = new Set(existing.map((h) => h.report.id));
  // Don't silently replace a report, name or checklist in this browser.
  return [...incoming.filter((h) => !ids.has(h.report.id)), ...existing];
}
