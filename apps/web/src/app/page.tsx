"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, ShieldCheck } from "lucide-react";
import type { AuditProgressEvent } from "@shopaudit/shared";
import { ReportDashboard } from "@/components/ReportDashboard";
import { Header, Footer, Guide, SamplePreview } from "@/components/Landing";
import { AuditForm, type AuditRequest } from "@/components/AuditForm";
import { HistoryPanel } from "@/components/HistoryPanel";
import { readAuditResponse } from "@/components/auditStream";
import {
  loadAuditHistory,
  saveAuditHistory,
  mergeHistory,
  MAX_STORED_REPORTS,
  type HistoryEntry,
  type AuditHistory,
} from "@/lib/history";
import { EXAMPLE_SAMPLE_REPORT } from "@/lib/sampleReport";

export default function HomePage() {
  const [loading, setLoading] = useState(false);
  const [events, setEvents] = useState<AuditProgressEvent[]>([]);
  const [error, setError] = useState("");
  const [cancelled, setCancelled] = useState(false);
  const [active, setActive] = useState<HistoryEntry | null>(null);
  const [history, setHistory] = useState<AuditHistory>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [storageError, setStorageError] = useState("");
  const request = useRef<AbortController | null>(null);
  const results = useRef<HTMLDivElement>(null);
  const historyPanel = useRef<HTMLDivElement>(null);
  const report = active?.report;
  const example = report?.id === EXAMPLE_SAMPLE_REPORT.id;
  useEffect(() => {
    function sync() {
      try {
        setHistory(loadAuditHistory());
        setStorageError("");
      } catch {
        setStorageError(
          "Can't read saved history. Check browser storage permissions or clear invalid ShopAudit data. You can still run and export audits.",
        );
      }
    }
    sync();
    window.addEventListener("storage", sync);
    return () => {
      request.current?.abort();
      window.removeEventListener("storage", sync);
    };
  }, []);
  useEffect(() => {
    if (historyOpen) historyPanel.current?.focus();
  }, [historyOpen]);
  useEffect(() => {
    if (report) results.current?.focus();
  }, [report]);

  function save(next: AuditHistory) {
    try {
      // Do not overwrite an existing unreadable database with an empty list.
      loadAuditHistory();
      saveAuditHistory(next);
      setHistory(next);
      setStorageError("");
      return true;
    } catch {
      setStorageError(
        "Couldn't save history. Check available browser storage. Export any open report before leaving.",
      );
      return false;
    }
  }
  function open(item: HistoryEntry) {
    setActive(item);
    setHistoryOpen(false);
    setError("");
    setCancelled(false);
    if (item.report === report) results.current?.focus();
  }
  async function run(input: AuditRequest) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setCancelled(false);
    setError("");
    setEvents([]);
    setHistoryOpen(false);
    try {
      const response = await fetch("/api/audit?stream=1", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/x-ndjson" },
        body: JSON.stringify(input),
        signal: controller.signal,
      });
      const result = await readAuditResponse(response, controller.signal, (event) =>
        setEvents((prev) => [...prev.slice(-5), event]),
      );
      controller.signal.throwIfAborted();
      const item = { report: result };
      open(item);
      try {
        const next = mergeHistory(loadAuditHistory(), [item]);
        if (next.length > MAX_STORED_REPORTS)
          setStorageError(
            "History is full. This report is not saved. Export it as JSON before leaving, then remove older reports to make space.",
          );
        else save(next);
      } catch {
        setStorageError("This report couldn't be saved. Export a copy before leaving.");
      }
    } catch (err) {
      if (controller.signal.aborted) setCancelled(true);
      else setError(err instanceof Error ? err.message : "Couldn't reach the audit server.");
    } finally {
      request.current = null;
      setLoading(false);
    }
  }

  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-white focus:p-3 focus:text-black"
      >
        Skip to content
      </a>
      <Header
        historyCount={history.length}
        historyOpen={historyOpen}
        onHistory={() => setHistoryOpen(!historyOpen)}
        onHome={() => {
          setActive(null);
          setHistoryOpen(false);
          window.scrollTo(0, 0);
        }}
      />
      <main id="main-content">
        {historyOpen && (
          <div ref={historyPanel} tabIndex={-1} className="frame mt-5 outline-none">
            <HistoryPanel
              history={history}
              onSave={save}
              disabled={loading}
              onOpen={open}
              onClose={() => setHistoryOpen(false)}
            />
          </div>
        )}
        {storageError && (
          <div className="frame mt-4" role="alert">
            <p className="rounded-xl bg-amber-100 p-4 text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-100">
              {storageError}
            </p>
          </div>
        )}
        <section className={report ? "" : "hero"}>
          <div
            className={
              report
                ? "frame pt-6"
                : "frame grid items-center gap-9 py-10 sm:py-16 lg:grid-cols-[1.13fr_1fr] lg:gap-14 lg:py-[88px]"
            }
          >
            <div className="min-w-0">
              {report ? (
                <h1 className="sr-only">Shopify audit dashboard</h1>
              ) : (
                <>
                  <p className="eyebrow">
                    <ShieldCheck size={17} aria-hidden />
                    Free · Open source · Read-only
                  </p>
                  <h1 className="mt-5 text-[clamp(2.45rem,4.65vw,4rem)] leading-[1.055] font-semibold tracking-[-0.055em]">
                    Audit your Shopify store.
                    <br />
                    <span className="accent">Know what to fix.</span>
                  </h1>
                  <p className="mt-5 mb-8 max-w-lg text-base leading-relaxed muted sm:text-lg">
                    Find broken links, slow pages and missing product details. See the evidence and
                    get step-by-step fixes for your storefront.
                  </p>
                </>
              )}
              <AuditForm
                onRun={run}
                onCancel={() => request.current?.abort()}
                loading={loading}
                error={error}
                cancelled={cancelled}
                events={events}
              />
              {!report && (
                <p className="mt-2 text-xs leading-5 muted">
                  Only audit stores you have permission to check. No Shopify login needed.
                </p>
              )}
            </div>
            {!report && (
              <SamplePreview
                disabled={loading}
                open={() => open({ report: EXAMPLE_SAMPLE_REPORT })}
              />
            )}
          </div>
        </section>
        <div className="frame">
          {report && (
            <div ref={results} tabIndex={-1} className="mt-5 outline-none">
              <ReportDashboard
                key={report.id}
                report={report}
                history={history.map((h) => h.report)}
                isExampleReport={example}
                completed={active.completed ?? []}
                saved={history.some((h) => h.report.id === report.id)}
                onComplete={(completed) => {
                  setActive({ ...active, completed });
                  if (history.some((h) => h.report.id === report.id))
                    save(history.map((h) => (h.report.id === report.id ? { ...h, completed } : h)));
                }}
              />
              <button
                type="button"
                className="quiet mt-6"
                onClick={() => {
                  setActive(null);
                  window.scrollTo(0, 0);
                }}
              >
                Back to start <ArrowRight size={15} aria-hidden />
              </button>
            </div>
          )}
          <Guide />
        </div>
      </main>
      <Footer />
    </>
  );
}
