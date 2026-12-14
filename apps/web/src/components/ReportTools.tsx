"use client";

import { useRef, useState } from "react";
import { ChevronDown, Download } from "lucide-react";
import type { AuditReport } from "@shopaudit/shared";
import {
  downloadPdfFromServer,
  exportCsvFromClient,
  exportHtmlFromClient,
  exportJsonFromClient,
  exportMarkdownFromClient,
} from "../lib/clientExports";
import { ScoreGauge } from "./ScoreGauge";

const formats = {
  PDF: downloadPdfFromServer,
  JSON: exportJsonFromClient,
  CSV: exportCsvFromClient,
  HTML: exportHtmlFromClient,
  Markdown: exportMarkdownFromClient,
};

export function ExportMenu({ report }: { report: AuditReport }) {
  const menu = useRef<HTMLDetailsElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function download(format: keyof typeof formats) {
    if (menu.current) menu.current.open = false;
    setBusy(true);
    setError("");
    try {
      await formats[format](report);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create export.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="relative">
      <details
        ref={menu}
        onKeyDown={(e) => {
          if (e.key === "Escape" && menu.current) {
            menu.current.open = false;
            menu.current.querySelector("summary")?.focus();
          }
        }}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false;
        }}
      >
        <summary className="btn list-none">
          <Download size={16} aria-hidden />
          {busy ? "Preparing…" : "Export report"} <ChevronDown size={14} aria-hidden />
        </summary>
        <div className="panel absolute right-0 z-10 mt-1 grid w-44 gap-0.5 p-1 shadow-xl">
          {(Object.keys(formats) as Array<keyof typeof formats>).map((format) => (
            <button
              type="button"
              key={format}
              className="quiet justify-start"
              aria-label={`Export ${format}`}
              disabled={busy}
              onClick={() => download(format)}
            >
              {format}
            </button>
          ))}
        </div>
      </details>
      {error && (
        <p role="alert" className="mt-2 max-w-xs text-xs text-rose-700 dark:text-rose-300">
          {error}
        </p>
      )}
    </div>
  );
}

const severityColors = {
  critical: "bg-rose-700",
  high: "bg-orange-500",
  medium: "bg-amber-400",
  low: "bg-sky-500",
};

export function Overview({ report, example = false }: { report: AuditReport; example?: boolean }) {
  const { score, crawl, shopify } = report;
  const { countsByStatus: statuses, countsBySeverity: counts } = score;
  const severities = Object.keys(severityColors) as Array<keyof typeof severityColors>;
  return (
    <section aria-label="Store health" className="panel p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow flex-wrap">
            Store health{" "}
            {example && (
              <span className="rounded-md bg-[var(--tint)] px-2 py-1 font-semibold">
                Example report
              </span>
            )}
          </p>
          <h2 className="mt-1 text-2xl font-semibold">{report.finalUrl}</h2>
          <p className="mt-1 text-sm muted">
            {new Date(report.createdAt).toLocaleString()} · {crawl.pagesCrawled} pages ·{" "}
            {(crawl.durationMs / 1000).toFixed(1)}s ·{" "}
            {shopify.isShopify
              ? `Shopify (${shopify.confidence} confidence)`
              : "Shopify not confirmed"}
            {shopify.themeName ? ` · ${shopify.themeName}` : ""}
          </p>
        </div>
        <ExportMenu report={report} />
      </div>
      <div className="rule mt-5 grid items-center gap-7 pt-5 sm:grid-cols-[auto_1fr] lg:grid-cols-[auto_1.5fr_1fr] lg:gap-12">
        <div className="flex flex-col items-center gap-2">
          <ScoreGauge score={score.overall} />
          <span className="text-sm muted">{score.coveragePercent}% rule coverage</span>
        </div>
        <div className="grid gap-2">
          {Object.values(score.categories).map((c) => (
            <div key={c.category}>
              <div className="flex justify-between gap-2 text-sm font-semibold">
                <span>{c.label}</span>
                <span>{c.score ?? "N/A"}</span>
              </div>
              <div
                aria-hidden
                className="mt-1 h-1.5 overflow-hidden rounded-full bg-[var(--border-subtle)]"
              >
                <div
                  className={`h-full rounded-full ${c.score === null ? "" : c.score >= 85 ? "bg-emerald-600 dark:bg-emerald-400" : c.score >= 60 ? "bg-amber-500" : "bg-rose-600"}`}
                  style={{ width: `${c.score ?? 0}%` }}
                />
              </div>
              <p className="mt-0.5 text-xs muted">
                {c.passedRules} passed · {c.failedRules} failed · {c.unknownRules} unknown ·{" "}
                {c.notApplicableRules ?? 0} N/A
              </p>
            </div>
          ))}
        </div>
        <div className="rounded-xl bg-[var(--bg-canvas)] p-4 sm:col-span-2 lg:col-span-1">
          <h3 className="text-base font-semibold">{statuses.fail} failed checks</h3>
          <p className="mt-1 text-xs muted">
            {statuses.pass} passed · {statuses.unknown} unknown · {statuses.not_applicable ?? 0} N/A
          </p>
          <div
            aria-hidden
            className="my-4 flex h-2 gap-0.5 overflow-hidden rounded-full bg-[var(--border-subtle)]"
          >
            {severities
              .filter((k) => counts[k] > 0)
              .map((k) => (
                <span key={k} className={severityColors[k]} style={{ flex: counts[k] }} />
              ))}
          </div>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
            {severities.map((k) => (
              <div key={k} className="flex items-center justify-between gap-1">
                <dt className="inline-flex items-center gap-1.5 capitalize">
                  <span aria-hidden className={`size-2 rounded-sm ${severityColors[k]}`} />
                  {k}
                </dt>
                <dd className="font-semibold">{counts[k]}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
      <details className="rule mt-5 pt-3 text-sm">
        <summary className="font-semibold accent">How scores are calculated</summary>
        <p className="mt-2 leading-6 muted">
          Methodology {score.methodologyVersion}: {score.formulaDescription}
        </p>
        <p className="mt-1 muted">
          Base weights:{" "}
          {Object.values(score.categories)
            .map((c) => `${c.label} ${Math.round(c.weight * 100)}%`)
            .join(" · ")}
          .
        </p>
      </details>
    </section>
  );
}

const ms = (value?: number) => (value === undefined ? "Not measured" : `${value} ms`);
const bytes = (value: number | null) =>
  value === null ? "Not measured" : `${(value / 1024).toFixed(1)} KiB`;

export function Measurements({ report }: { report: AuditReport }) {
  const { coreWebVitals: v, resourceTotals } = report;
  const lab = {
    pagespeed_insights: "PageSpeed Insights (mobile)",
    playwright_timing: "Playwright (desktop)",
    unavailable: "Unavailable",
  };
  return (
    <section className="space-y-4" aria-label="Performance measurements">
      <div className="panel p-5">
        <h3 className="font-semibold">Lab test · {lab[v.source]}</h3>
        <p className="mt-1 text-sm muted">{v.note}</p>
        <dl className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          {Object.entries({
            "Largest contentful paint": ms(v.lcpMs),
            "Layout shift": v.cls ?? "Not measured",
            "First contentful paint": ms(v.fcpMs),
            "Time to first byte": ms(v.ttfbMs),
          }).map(([label, val]) => (
            <div key={label}>
              <dt className="text-xs muted">{label}</dt>
              <dd className="mt-1 font-semibold">{val}</dd>
            </div>
          ))}
        </dl>
        {v.performanceScore !== undefined && (
          <p className="mt-3 text-sm">
            Lighthouse performance: {v.performanceScore}/100 · Speed index: {ms(v.speedIndexMs)}
          </p>
        )}
      </div>
      <div className="panel p-5">
        <h3 className="font-semibold">Real-user data · Chrome UX Report</h3>
        <p className="mt-1 text-sm muted">
          {v.field
            ? `75th percentile for this ${v.field.scope} · LCP: ${ms(v.field.lcpMs)} · CLS: ${v.field.cls ?? "Not measured"} · INP: ${ms(v.field.inpMs)}`
            : "No field sample available. Lab timings do not describe the experience of all visitors."}
        </p>
      </div>
      <div className="panel space-y-3 p-5 text-sm">
        <h3 className="text-base font-semibold">Browser transfer sizes</h3>
        {resourceTotals?.length ? (
          resourceTotals.map((page, i) => (
            <div key={i} className="rule pt-3">
              <h4 className="font-semibold">{page.pageUrl}</h4>
              <p className="mt-1 muted">
                Measured {page.measuredRequests} of {page.observedRequests} observed requests ·
                Transfer: {bytes(page.measuredTransferBytes)} · Third party:{" "}
                {bytes(page.thirdPartyMeasuredBytes)}
              </p>
              {page.measuredTransferBytes !== null && (
                <dl className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {Object.entries(page.byType).map(([kind, size]) => (
                    <div key={kind}>
                      <div className="flex justify-between gap-2 text-xs">
                        <dt className="capitalize">{kind}</dt>
                        <dd>{bytes(size)}</dd>
                      </div>
                      <div
                        className="mt-1 h-1 overflow-hidden rounded bg-[var(--border-subtle)]"
                        aria-hidden
                      >
                        <div
                          className="h-full bg-emerald-600"
                          style={{
                            width: `${Math.min(100, (100 * size) / Math.max(1, page.measuredTransferBytes ?? 0))}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </dl>
              )}
            </div>
          ))
        ) : (
          <p className="muted">
            No browser transfer samples in this report. Try a new audit with browser checks enabled.
          </p>
        )}
      </div>
    </section>
  );
}

type PreviewPage = NonNullable<NonNullable<AuditReport["inventory"]>["previewPages"]>[number];

function Simulator({ page }: { page: PreviewPage }) {
  const [title, setTitle] = useState(page.title ?? "");
  const [description, setDescription] = useState(page.description ?? "");
  return (
    <div className="grid gap-5 md:grid-cols-2">
      <div className="space-y-4">
        <label className="grid gap-1 text-sm">
          Page title
          <input
            type="text"
            className="field"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <span className="text-xs muted">{title.length} characters</span>
        </label>
        <label className="grid gap-1 text-sm">
          Meta description
          <textarea
            className="field"
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <span className="text-xs muted">{description.length} characters</span>
        </label>
        <button
          type="button"
          className="btn"
          onClick={() => {
            setTitle(page.title ?? "");
            setDescription(page.description ?? "");
          }}
        >
          Reset preview
        </button>
      </div>
      <div className="space-y-4">
        <div className="rounded-xl bg-[var(--bg-canvas)] p-4">
          <h4 className="eyebrow">Search simulation</h4>
          <p className="mt-4 line-clamp-1 text-xs muted">{page.url}</p>
          <p className="mt-1 line-clamp-2 text-xl text-blue-800 dark:text-blue-300">
            {title || "No title"}
          </p>
          <p className="mt-1 line-clamp-3 text-sm muted">{description || "No description"}</p>
        </div>
        <div className="rounded-xl bg-[var(--bg-canvas)] p-4">
          <h4 className="eyebrow">Social preview · Open Graph</h4>
          <p className="mt-3 text-xs muted">Image URL: {page.socialImage || "Not recorded"}</p>
          <p className="mt-2 font-semibold">{page.socialTitle || "No social title recorded"}</p>
          <p className="mt-1 text-sm muted">
            {page.socialDescription || "No social description recorded"}
          </p>
        </div>
      </div>
    </div>
  );
}

export function PreviewTools({ report }: { report: AuditReport }) {
  const [index, setIndex] = useState(0);
  const pages = report.inventory?.previewPages?.length
    ? report.inventory.previewPages
    : report.pages.map((p) => ({
        url: p.finalUrl,
        title: p.title ?? null,
        description: null,
        socialImage: null,
        socialTitle: null,
        socialDescription: null,
      }));
  return (
    <section className="panel space-y-4 p-5">
      <h3 className="font-semibold">Search and social previews</h3>
      <p className="text-sm muted">
        Simulation only. Search engines may rewrite snippets. Edits stay here until you leave this
        page and never change your store. Social metadata is read-only and remote images aren’t
        loaded.
      </p>
      {pages.length ? (
        <>
          <select
            className="field w-full"
            aria-label="Preview page"
            value={index}
            onChange={(e) => setIndex(Number(e.target.value))}
          >
            {pages.map((p, i) => (
              <option key={i} value={i}>
                {p.url}
              </option>
            ))}
          </select>
          <Simulator key={index} page={pages[index]} />
        </>
      ) : (
        <p>No sampled pages to preview.</p>
      )}
    </section>
  );
}
