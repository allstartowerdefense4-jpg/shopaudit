import type { AuditReport } from "@shopaudit/shared";

function csvCell(value: unknown): string {
  const str = String(value ?? "");
  const safe = /^(?:[\t\r\n]|\s*[=+\-@＝＋－＠])/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function exportReportToCsv(report: AuditReport): string {
  const headers = [
    "Rule ID",
    "Category",
    "Name",
    "Status",
    "Severity",
    "Difficulty",
    "Summary",
    "Checked Count",
    "Passed Count",
    "Failed Count",
    "Affected URLs",
    "Evidence Details",
    "Recommendation",
    "Fix Steps",
    "Shopify Fix Steps",
    "Docs URL",
  ];

  const rows = [headers.map(csvCell).join(",")];

  for (const rule of report.rules) {
    const row = [
      rule.id,
      rule.category,
      rule.name,
      rule.status,
      rule.severity,
      rule.difficulty,
      rule.summary,
      rule.checkedCount,
      rule.passedCount,
      rule.failedCount,
      rule.affectedUrls.join(" | "),
      rule.evidence.map((e) => `${e.url}: ${e.detail}`).join(" | "),
      rule.recommendation,
      rule.fixSteps.join(" | "),
      (rule.shopifyFixSteps ?? []).join(" | "),
      rule.docsUrl,
    ];
    rows.push(row.map(csvCell).join(","));
  }

  return rows.join("\r\n");
}
