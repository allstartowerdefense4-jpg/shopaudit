import { describe, expect, it } from "vitest";
import { exportReportToCsv, exportReportToJson, exportReportToPdf } from "@shopaudit/core";
import { type AuditReport } from "@shopaudit/shared";
import { MOCK_REPORT } from "./fixtures/report.js";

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
