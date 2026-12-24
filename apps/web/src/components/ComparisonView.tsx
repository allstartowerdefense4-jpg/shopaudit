"use client";

import { useMemo, useState } from "react";
import { ArrowDownRight, ArrowUpRight, GitCompare, Minus } from "lucide-react";
import type { AuditReport } from "@shopaudit/shared";
import { compareReports, SAMPLE_LABELS } from "@shopaudit/shared/scoring";

interface ComparisonViewProps {
  currentReport: AuditReport;
  history: AuditReport[];
}

export function ComparisonView({ currentReport, history }: ComparisonViewProps) {
  const candidates = useMemo(
    () =>
      history
        .filter(
          (h) =>
            h.id !== currentReport.id &&
            new URL(h.finalUrl).host === new URL(currentReport.finalUrl).host,
        )
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)),
    [history, currentReport.id, currentReport.finalUrl],
  );

  const [baselineId, setBaselineId] = useState<string>(
    candidates.find((h) => Date.parse(h.createdAt) < Date.parse(currentReport.createdAt))?.id ??
      candidates[0]?.id ??
      "",
  );

  const baseline = candidates.find((c) => c.id === baselineId) ?? candidates[0];

  if (!baseline) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-slate-700 dark:bg-slate-900/50">
        <GitCompare className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
        <h3 className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
          No other saved audits for this store
        </h3>
        <p className="mx-auto mt-1 max-w-md text-xs text-slate-600 dark:text-slate-400">
          Run another audit of the same host or import its JSON report into History. Reports from
          different stores are never compared.
        </p>
      </div>
    );
  }

  const comparison = compareReports(baseline, currentReport);

  const warnings = [...(comparison.warnings ?? [])];
  if (Date.parse(baseline.createdAt) >= Date.parse(currentReport.createdAt))
    warnings.push(
      "The baseline is not older. Changes are shown from the selected baseline to this report.",
    );
  if (baseline.crawl.playwrightUsed !== currentReport.crawl.playwrightUsed)
    warnings.push("Browser checks were enabled for only one audit.");
  const points = [...candidates, currentReport]
    .filter((h) => h.score.methodologyVersion === currentReport.score.methodologyVersion)
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  const a = baseline.coreWebVitals,
    b = currentReport.coreWebVitals;
  const sameLab = a.source === b.source && a.source !== "unavailable";
  const ms = (n?: number) => (n !== undefined ? `${n} ms` : "N/A");
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Before & After Comparison
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Comparing current audit against a saved baseline from local browser history.
          </p>
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <label
            htmlFor="baseline-select"
            className="text-xs font-medium text-slate-600 dark:text-slate-300"
          >
            Baseline audit:
          </label>
          <select
            id="baseline-select"
            value={baseline.id}
            onChange={(e) => setBaselineId(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            {candidates.map((item) => (
              <option key={item.id} value={item.id}>
                {new URL(item.finalUrl).hostname} — {new Date(item.createdAt).toLocaleString()} (
                {item.score.overall ?? "N/A"}/100)
              </option>
            ))}
          </select>
        </div>
      </div>

      {warnings.length > 0 && (
        <ul className="list-disc space-y-1 rounded-xl bg-amber-100 py-4 pr-4 pl-8 text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-100">
          {warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}
      <div className="panel p-5 text-sm leading-6">
        <h3 className="font-semibold">Baseline → current</h3>
        <p>
          Coverage {baseline.score.coveragePercent}% → {currentReport.score.coveragePercent}% ·
          Pages {baseline.crawl.pagesCrawled} → {currentReport.crawl.pagesCrawled}
        </p>
        {sameLab ? (
          <p>
            Lab LCP: {ms(a.lcpMs)} → {ms(b.lcpMs)} · CLS: {a.cls ?? "N/A"} → {b.cls ?? "N/A"} ·
            TTFB: {ms(a.ttfbMs)} → {ms(b.ttfbMs)}
          </p>
        ) : (
          <p className="muted">Comparable lab timings are unavailable.</p>
        )}
        {baseline.shopify.themeName && currentReport.shopify.themeName && (
          <p>
            Theme: {baseline.shopify.themeName} → {currentReport.shopify.themeName}. A change in
            score alone does not identify the cause.
          </p>
        )}
        {points.length > 1 && (
          <details className="rule mt-3 pt-3">
            <summary className="font-semibold">Score history · same methodology</summary>
            <ol className="mt-3 space-y-2">
              {points.map((h) => (
                <li key={h.id} className="flex items-center gap-3 text-xs">
                  <span>{new Date(h.createdAt).toLocaleString()}</span>
                  <span
                    className="h-2 flex-1 overflow-hidden rounded bg-[var(--border-subtle)]"
                    aria-hidden
                  >
                    <span
                      className="block h-full bg-emerald-600"
                      style={{ width: `${h.score.overall ?? 0}%` }}
                    />
                  </span>
                  <span>
                    {h.score.overall ?? "N/A"} · {h.score.coveragePercent}% coverage
                  </span>
                </li>
              ))}
            </ol>
          </details>
        )}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <DeltaCard label="Overall Score" delta={comparison.overallDelta} />
        {Object.entries(comparison.categoryDeltas).map(([cat, delta]) => (
          <DeltaCard
            key={cat}
            label={
              currentReport.score.categories[cat as keyof typeof currentReport.score.categories]
                .label
            }
            delta={delta}
          />
        ))}
      </div>

      {!!comparison.pageRechecks?.length && (
        <details className="panel p-4">
          <summary className="font-semibold">Previously affected pages to recheck</summary>
          <ul className="mt-2 space-y-2 break-words text-sm">
            {comparison.pageRechecks.map((p) => (
              <li key={JSON.stringify([p.ruleId, p.url])}>
                {p.ruleId}: {p.url ?? "URL unknown"}. {SAMPLE_LABELS[p.sample]}.
              </li>
            ))}
          </ul>
        </details>
      )}
      <div className="grid gap-4 md:grid-cols-3">
        <ComparisonList
          title={`Rules now passing in the sample (${comparison.newlyPassed.length})`}
          tone="emerald"
          items={comparison.newlyPassed.map((r) => ({ id: r.id, name: r.name, sub: r.summary }))}
          emptyText="No rules changed from failing to passing."
        />
        <ComparisonList
          title={`Newly Failed (${comparison.newlyFailed.length})`}
          tone="rose"
          items={comparison.newlyFailed.map((r) => ({ id: r.id, name: r.name, sub: r.summary }))}
          emptyText="No new regressions detected."
        />
        <ComparisonList
          title={`Still Failing (${comparison.unchangedFailed.length})`}
          tone="amber"
          items={comparison.unchangedFailed.map((r) => ({
            id: r.id,
            name: r.name,
            sub: r.summary,
          }))}
          emptyText="No unchanged failures."
        />
      </div>
    </div>
  );
}

function DeltaCard({ label, delta }: { label: string; delta: number | null }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="text-xs font-medium text-slate-600 dark:text-slate-400">{label}</div>
      <div className="mt-2 flex items-center gap-1.5 text-xl font-bold">
        {delta === null ? (
          <span className="text-slate-400">N/A</span>
        ) : delta > 0 ? (
          <>
            <ArrowUpRight className="h-5 w-5 text-emerald-500" aria-hidden="true" />
            <span className="text-emerald-700 dark:text-emerald-400">+{delta}</span>
          </>
        ) : delta < 0 ? (
          <>
            <ArrowDownRight className="h-5 w-5 text-rose-500" aria-hidden="true" />
            <span className="text-rose-700 dark:text-rose-400">{delta}</span>
          </>
        ) : (
          <>
            <Minus className="h-5 w-5 text-slate-400" aria-hidden="true" />
            <span className="text-slate-600 dark:text-slate-300">0</span>
          </>
        )}
      </div>
    </div>
  );
}

function ComparisonList({
  title,
  tone,
  items,
  emptyText,
}: {
  title: string;
  tone: "emerald" | "rose" | "amber";
  items: Array<{ id: string; name: string; sub: string }>;
  emptyText: string;
}) {
  const headerTone =
    tone === "emerald"
      ? "text-emerald-700 dark:text-emerald-400"
      : tone === "rose"
        ? "text-rose-700 dark:text-rose-400"
        : "text-amber-800 dark:text-amber-400";

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <h4 className={`text-xs font-semibold uppercase tracking-wider ${headerTone}`}>{title}</h4>
      {items.length === 0 ? (
        <p className="mt-3 text-xs text-slate-600 dark:text-slate-400">{emptyText}</p>
      ) : (
        <ul className="mt-3 space-y-2.5">
          {items.map((item) => (
            <li
              key={item.id}
              className="border-b border-slate-100 pb-2 last:border-b-0 dark:border-slate-800"
            >
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                {item.name}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                {item.sub}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
