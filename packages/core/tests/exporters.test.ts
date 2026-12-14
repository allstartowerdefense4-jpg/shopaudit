import { describe, expect, it } from "vitest";
import {
  exportReportToCsv,
  exportReportToJson,
  exportReportToPdf,
} from "@shopaudit/core";
import { calculateScoreBreakdown, type AuditReport } from "@shopaudit/shared";

const MOCK_REPORT: AuditReport = {
  version: "0.1.0",
  id: "test-report-1",
  targetUrl: "https://example.myshopify.com/",
  finalUrl: "https://example.myshopify.com/",
  createdAt: "2026-12-14T00:00:00Z",
  shopify: {
    isShopify: true,
    confidence: "high",
    signals: ["cdn.shopify.com"],
    themeName: "Dawn",
  },
  crawl: {
    startUrl: "https://example.myshopify.com/",
    normalizedOrigin: "https://example.myshopify.com",
    startedAt: "2026-12-14T00:00:00Z",
    completedAt: "2026-12-14T00:00:02Z",
    durationMs: 2000,
    pagesCrawled: 1,
    pageLimit: 10,
    robotsTxtFound: true,
    robotsTxtAllowsCrawl: true,
    sitemapFound: true,
    sitemapUrlsCount: 10,
    playwrightUsed: false,
    blockedOrSkippedUrls: [],
  },
  rules: [
    {
      id: "seo-page-title",
      name: "=SUM(1,1) Title Check",
      category: "seo",
      description: "Checks titles",
      severity: "critical",
      difficulty: "easy",
      whyItMatters: "Matters for CTR",
      recommendation: "Add title",
      fixSteps: ["Add title tag"],
      docsUrl: "https://example.com",
      status: "fail",
      passRatio: 0,
      summary: "Missing title",
      evidence: [{ url: "https://example.myshopify.com/", detail: "Missing <title>" }],
      affectedUrls: ["https://example.myshopify.com/"],
      checkedCount: 1,
      passedCount: 0,
      failedCount: 1,
    },
  ],
  score: calculateScoreBreakdown([]),
  manualChecks: [
    {
      id: "m1",
      category: "accessibility",
      title: "Keyboard nav check",
      reason: "Needs human Tab test",
      howToVerify: "Press Tab",
    },
  ],
  pages: [],
  coreWebVitals: { source: "unavailable" },
  limitations: ["Sample limitation"],
};
MOCK_REPORT.score = calculateScoreBreakdown(MOCK_REPORT.rules);

describe("Report exporters (JSON, CSV, PDF)", () => {
  it("exports valid JSON", () => {
    const json = exportReportToJson(MOCK_REPORT);
    const parsed = JSON.parse(json) as AuditReport;
    expect(parsed.id).toBe("test-report-1");
  });

  it("exports RFC-4180 CSV with spreadsheet formula-injection protection", () => {
    const csv = exportReportToCsv(MOCK_REPORT);
    expect(csv).toContain("Rule ID");
    expect(csv).toContain("'=SUM(1,1) Title Check");
  });

  it("generates a valid PDF binary buffer", async () => {
    const pdf = await exportReportToPdf(MOCK_REPORT);
    expect(Buffer.isBuffer(pdf)).toBe(true);
    expect(pdf.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    expect(pdf.length).toBeGreaterThan(1000);
  });
});
