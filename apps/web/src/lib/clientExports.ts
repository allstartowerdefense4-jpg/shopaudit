import type { AuditReport } from "@shopaudit/shared";

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function exportJsonFromClient(report: AuditReport): void {
  const host = safeFilenameHost(report.finalUrl);
  downloadTextFile(
    `shopaudit-${host}.json`,
    JSON.stringify(report, null, 2),
    "application/json;charset=utf-8",
  );
}

function csvCell(value: unknown): string {
  const str = String(value ?? "");
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function exportCsvFromClient(report: AuditReport): void {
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
    rows.push(
      [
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
      ]
        .map(csvCell)
        .join(","),
    );
  }
  const host = safeFilenameHost(report.finalUrl);
  downloadTextFile(
    `shopaudit-${host}.csv`,
    rows.join("\r\n"),
    "text/csv;charset=utf-8",
  );
}

export async function downloadPdfFromServer(report: AuditReport): Promise<void> {
  const res = await fetch("/api/export/pdf", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ report }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error((err as { error?: string }).error ?? "PDF export failed.");
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `shopaudit-${safeFilenameHost(report.finalUrl)}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function safeFilenameHost(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/[^a-zA-Z0-9.-]/g, "_");
  } catch {
    return "store";
  }
}
