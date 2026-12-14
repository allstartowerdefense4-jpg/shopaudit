import { describe, it, expect } from "vitest";
import {
  exportReportToMarkdown,
  exportReportToHtml,
  exportReportToCsv,
} from "@shopaudit/core/reports";
import { exportReportToPdf } from "@shopaudit/core";
import { calculateScoreBreakdown } from "@shopaudit/shared";
import { MOCK_REPORT } from "./fixtures/report.js";

describe("Portable reporting", () => {
  it("escapes hostile content, keeps web references and blocks active or credentialed links", () => {
    const report = structuredClone(MOCK_REPORT);
    report.shopify.themeName = "</title><script>bad()</script>";
    report.rules[0].summary = "<img src=x onerror=bad()>\\\n# Fake heading ![bad](javascript:bad)";
    report.rules[0].docsUrl = "javascript:bad()";
    report.rules[0].affectedUrls.push("https://foo:bar@example.org/");
    const html = exportReportToHtml(report);
    expect(html).toContain("default-src 'none'");
    expect(html).not.toMatch(
      /<(script|img|iframe|object)\b|href="(javascript:|https:\/\/foo:bar)/i,
    );
    expect(html).toContain("&lt;/title&gt;");
    expect(html).toContain(`href="${report.finalUrl}"`);
    const md = exportReportToMarkdown(report);
    expect(md).not.toMatch(
      /<script>|<img |!\[bad\]|\n# Fake heading|<javascript:|<https:\/\/foo:bar/,
    );
    expect(md).toContain(`<${report.finalUrl}>`);
    expect(md).toContain("- [ ] Keyboard nav check");
  });

  it("prioritizes failures without mutating the report and preserves zero measurements", () => {
    const report = structuredClone(MOCK_REPORT);
    report.rules.unshift({
      ...report.rules[0],
      id: "low",
      name: "Lower priority",
      severity: "low",
    });
    report.rules.push({
      ...report.rules[0],
      id: "na",
      name: "Skipped",
      status: "not_applicable",
      summary: "No products",
    });
    report.coreWebVitals = {
      source: "pagespeed_insights",
      cls: 0,
      field: { scope: "origin", inpMs: 170, cls: 0.05 },
      performanceScore: 87,
    };
    report.score = calculateScoreBreakdown(report.rules);
    const before = structuredClone(report);
    for (const render of [exportReportToHtml, exportReportToMarkdown]) {
      const result = render(report);
      expect(result.indexOf("CRITICAL")).toBeLessThan(result.indexOf("LOW"));
      expect(result).toContain("No products");
      expect(result).toContain("CLS: 0");
      expect(result).toContain("Real-user data");
      expect(result).toContain("INP: 170 ms");
      expect(result).toContain("87/100");
      expect(result).toContain("LCP: Not measured");
      expect(result).toContain("Sample limitation");
      expect(result).not.toContain("undefined");
    }
    expect(report).toEqual(before);
  });

  it("shows absent coverage rather than implying a passing score", () => {
    const report = { ...MOCK_REPORT, rules: [], score: calculateScoreBreakdown([]) };
    expect(exportReportToMarkdown(report)).toContain("Overall score: Not measured");
    expect(exportReportToHtml(report)).toContain("Coverage: 0%");
  });

  it("protects CSV text with a leading whitespace formula and quotes", () => {
    const report = structuredClone(MOCK_REPORT);
    report.rules[0].summary = '   =HYPERLINK("x")';
    expect(exportReportToCsv(report)).toContain(`"'   =HYPERLINK(""x"")"`);
  });

  it("paginates verbose PDF evidence with safe link annotations and a complete trailer", async () => {
    const report = structuredClone(MOCK_REPORT);
    report.rules[0].docsUrl = "javascript:bad";
    report.rules[0].evidence[0].detail = "Long evidence. ".repeat(1800);
    const pdf = (await exportReportToPdf(report)).toString("latin1");
    expect(pdf.match(/\/Type \/Page\b/g)?.length).toBeGreaterThan(2);
    expect(pdf).toContain("/Subtype /Link");
    expect(pdf).toContain(`/URI (${report.finalUrl})`);
    expect(pdf).not.toContain("/URI (javascript:");
    expect(pdf.trim()).toMatch(/%%EOF$/);
  });
});
