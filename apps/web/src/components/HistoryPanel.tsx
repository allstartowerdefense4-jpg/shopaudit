"use client";
import { useRef, useState } from "react";
import { Download, History, Pencil, Trash2, Upload, X } from "lucide-react";
import {
  MAX_IMPORT_BYTES,
  MAX_STORED_REPORTS,
  mergeHistory,
  parseImport,
  type AuditHistory,
  type HistoryEntry,
} from "../lib/history";
import { downloadTextFile } from "../lib/clientExports";

export function HistoryPanel({
  history,
  onOpen,
  onSave,
  onClose,
  disabled,
}: {
  history: AuditHistory;
  onOpen: (item: HistoryEntry) => void;
  onSave: (items: AuditHistory) => boolean;
  onClose: () => void;
  disabled: boolean;
}) {
  const [query, setQuery] = useState("");
  const [store, setStore] = useState("");
  const [date, setDate] = useState("");
  const [feedback, setFeedback] = useState("");
  const [editing, setEditing] = useState("");
  const [importing, setImporting] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const stores = Array.from(
    new Set(history.map(({ report }) => new URL(report.finalUrl).host)),
  ).sort();
  const rows = history.filter(({ report, name }) => {
    const created = new Date(report.createdAt);
    const local = new Date(created.getTime() - created.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 10);
    return (
      (!store || new URL(report.finalUrl).host === store) &&
      (!date || local === date) &&
      `${name ?? ""} ${report.finalUrl}`.toLowerCase().includes(query.trim().toLowerCase())
    );
  });
  const bytes = new Blob([JSON.stringify(history)]).size;
  function reset() {
    setQuery("");
    setStore("");
    setDate("");
  }
  async function restore(file: File) {
    setImporting(true);
    try {
      if (file.size > MAX_IMPORT_BYTES) throw new Error("Choose a JSON file smaller than 5 MB.");
      const incoming = parseImport(await file.text());
      const next = mergeHistory(history, incoming);
      if (next.length === history.length) {
        setFeedback("These reports are already in your history.");
        return;
      }
      if (next.length > MAX_STORED_REPORTS)
        throw new Error("Not enough space. Remove older reports first. Nothing was imported.");
      if (onSave(next)) {
        reset();
        setFeedback(`Imported ${next.length - history.length} report(s). Existing entries kept.`);
      }
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Could not import history.");
    } finally {
      setImporting(false);
    }
  }
  return (
    <section aria-label="Local audit history" className="panel animate-fade-slide p-4 sm:p-6">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-semibold">
            <History size={20} aria-hidden />
            Audit history
          </h2>
          <p className="mt-1 text-sm muted">
            This browser · {history.length}/{MAX_STORED_REPORTS} reports · {Math.ceil(bytes / 1024)}{" "}
            KB of JSON
          </p>
        </div>
        <button type="button" className="quiet" onClick={onClose} aria-label="Close history">
          <X size={18} aria-hidden />
        </button>
      </div>
      <div className="my-4 flex flex-wrap items-center gap-2">
        <input
          ref={fileInput}
          hidden
          type="file"
          accept=".json,application/json"
          aria-label="Import JSON file"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.currentTarget.value = "";
            if (f) void restore(f);
          }}
        />
        <button
          type="button"
          className="btn"
          disabled={importing || disabled}
          onClick={() => fileInput.current?.click()}
        >
          <Upload size={15} aria-hidden />
          {importing ? "Reading…" : "Import JSON"}
        </button>
        {history.length > 0 && (
          <>
            <button
              type="button"
              className="btn"
              onClick={() =>
                downloadTextFile(
                  "shopaudit-history.json",
                  JSON.stringify(history),
                  "application/json",
                )
              }
            >
              <Download size={15} aria-hidden />
              Back up history
            </button>
            <button
              type="button"
              className="quiet text-rose-700 dark:text-rose-300"
              disabled={disabled || importing}
              onClick={() => {
                if (
                  window.confirm("Delete all saved reports and checklists from this browser?") &&
                  onSave([])
                ) {
                  reset();
                  setFeedback("History cleared.");
                }
              }}
            >
              Clear all
            </button>
          </>
        )}
      </div>
      <p role="status" className="mb-2 text-sm muted">
        {feedback}
      </p>
      {history.length > 0 ? (
        <>
          <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
            <input
              className="field"
              type="search"
              aria-label="Search history"
              placeholder="Search by name or URL"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <select
              className="field"
              aria-label="Filter history by store"
              value={store}
              onChange={(e) => setStore(e.target.value)}
            >
              <option value="">All stores</option>
              {stores.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <input
              className="field"
              aria-label="Filter history by date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
          <div className="mt-4 max-h-96 overflow-y-auto">
            {rows.length === 0 && (
              <p className="muted text-sm">
                No matching reports.{" "}
                <button type="button" className="quiet underline" onClick={reset}>
                  Reset filters
                </button>
              </p>
            )}
            {rows.map((item) => {
              const { report, name } = item;
              const title = name || new URL(report.finalUrl).host;
              return (
                <div key={report.id} className="rule flex flex-wrap items-center gap-1 py-2">
                  {editing === report.id ? (
                    <form
                      className="flex w-full flex-wrap gap-2"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const nextName = String(
                          new FormData(e.currentTarget).get("name") ?? "",
                        ).trim();
                        if (
                          onSave(
                            history.map((h) =>
                              h === item ? { ...item, name: nextName || undefined } : h,
                            ),
                          )
                        )
                          setEditing("");
                      }}
                    >
                      <input
                        name="name"
                        aria-label="Report name"
                        className="field flex-1"
                        maxLength={90}
                        defaultValue={title}
                        autoFocus
                      />
                      <button className="btn" disabled={importing || disabled}>
                        Save
                      </button>
                      <button type="button" className="quiet" onClick={() => setEditing("")}>
                        Cancel
                      </button>
                    </form>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="min-w-0 flex-1 text-left text-sm hover:underline"
                        disabled={disabled || importing}
                        onClick={() => onOpen(item)}
                      >
                        <span className="block font-semibold">{title}</span>
                        <span className="text-xs muted">
                          {name && `${new URL(report.finalUrl).host} · `}
                          {new Date(report.createdAt).toLocaleString()} · Score{" "}
                          {report.score.overall ?? "N/A"}
                        </span>
                      </button>
                      <button
                        type="button"
                        aria-label={`Rename ${title}`}
                        className="quiet"
                        disabled={importing || disabled}
                        onClick={() => setEditing(report.id)}
                      >
                        <Pencil size={16} aria-hidden />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${title}`}
                        className="quiet"
                        disabled={importing || disabled}
                        onClick={() => {
                          if (
                            window.confirm(`Remove ${title} from history?`) &&
                            onSave(history.filter((h) => h !== item))
                          ) {
                            setStore("");
                            setFeedback("Report removed.");
                          }
                        }}
                      >
                        <Trash2 size={16} aria-hidden />
                      </button>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </>
      ) : (
        <p className="rule pt-4 text-sm muted">
          No saved audits yet. Run an audit or import a report to start comparing results.
        </p>
      )}
    </section>
  );
}
