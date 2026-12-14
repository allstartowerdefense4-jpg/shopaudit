import {
  exportReportToCsv,
  exportReportToJson,
  exportReportToHtml,
  exportReportToMarkdown,
} from "@shopaudit/core/reports";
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
    exportReportToJson(report),
    "application/json;charset=utf-8",
  );
}

export function exportCsvFromClient(report: AuditReport): void {
  downloadTextFile(
    `shopaudit-${safeFilenameHost(report.finalUrl)}.csv`,
    exportReportToCsv(report),
    "text/csv;charset=utf-8",
  );
}

export function exportHtmlFromClient(report: AuditReport): void {
  downloadTextFile(
    `shopaudit-${safeFilenameHost(report.finalUrl)}.html`,
    exportReportToHtml(report),
    "text/html;charset=utf-8",
  );
}

export function exportMarkdownFromClient(report: AuditReport): void {
  downloadTextFile(
    `shopaudit-${safeFilenameHost(report.finalUrl)}.md`,
    exportReportToMarkdown(report),
    "text/markdown;charset=utf-8",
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
