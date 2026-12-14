import type { AuditReport } from "@shopaudit/shared";

export function exportReportToJson(report: AuditReport, pretty = true): string {
  return JSON.stringify(report, null, pretty ? 2 : 0);
}
