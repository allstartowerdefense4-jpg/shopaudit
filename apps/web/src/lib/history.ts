import type { AuditReport } from "@shopaudit/shared";

const STORAGE_KEY = "shopaudit.local_history.v1";
const MAX_STORED_REPORTS = 15;

export function loadAuditHistory(): AuditReport[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AuditReport[]) : [];
  } catch {
    return [];
  }
}

export function saveAuditToHistory(report: AuditReport): AuditReport[] {
  const current = loadAuditHistory().filter((r) => r.id !== report.id);
  const next = [report, ...current].slice(0, MAX_STORED_REPORTS);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Handle storage quota gracefully by keeping fewer items
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next.slice(0, 5)));
    } catch {
      // Ignore if localStorage is completely blocked
    }
  }
  return next;
}

export function deleteAuditFromHistory(id: string): AuditReport[] {
  const next = loadAuditHistory().filter((r) => r.id !== id);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function clearAuditHistory(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}
