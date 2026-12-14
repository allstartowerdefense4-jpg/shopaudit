"use client";

import { useMemo, useState } from "react";
import { ArrowDownRight, ArrowUpRight, GitCompare, Minus } from "lucide-react";
import { compareReports, type AuditReport } from "@shopaudit/shared";

interface ComparisonViewProps {
  currentReport: AuditReport;
  history: AuditReport[];
}

export function ComparisonView({ currentReport, history }: ComparisonViewProps) {
  const candidates = useMemo(
    () => history.filter((h) => h.id !== currentReport.id),
    [history, currentReport.id],
  );

  const [baselineId, setBaselineId] = useState<string>(candidates[0]?.id ?? "");

  const baseline = candidates.find((c) => c.id === baselineId) ?? candidates[0];

  if (!baseline) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-slate-700 dark:bg-slate-900/50">
        <GitCompare className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
        <h3 className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
          No earlier saved audits to compare yet
        </h3>
        <p className="mx-auto mt-1 max-w-md text-xs text-slate-600 dark:text-slate-400">
          Run at least two audits in this browser (stored in local history) to compare before-and-after
          scores and see which issues were fixed or introduced.
        </p>
      </div>
    );
  }

  const comparison = compareReports(baseline, currentReport);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Before & After Comparison
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Comparing current audit against a saved baseline from local browser history.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor="baseline-select" className="text-xs font-medium text-slate-600 dark:text-slate-300">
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

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <DeltaCard label="Overall Score" delta={comparison.overallDelta} />
        {Object.entries(comparison.categoryDeltas).map(([cat, delta]) => (
          <DeltaCard
            key={cat}
            label={currentReport.score.categories[cat as keyof typeof currentReport.score.categories].label}
            delta={delta}
          />
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <ComparisonList
          title={`Newly Passed (${comparison.newlyPassed.length})`}
          tone="emerald"
          items={comparison.newlyPassed.map((r) => ({ id: r.id, name: r.name, sub: r.summary }))}
          emptyText="No newly fixed rules compared to baseline."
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
          items={comparison.unchangedFailed.map((r) => ({ id: r.id, name: r.name, sub: r.summary }))}
          emptyText="No unchanged failures."
        />
      </div>
    </div>
  );
}

function DeltaCard({ label, delta }: { label: string; delta: number | null }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</div>
      <div className="mt-2 flex items-center gap-1.5 text-xl font-bold">
        {delta === null ? (
          <span className="text-slate-400">N/A</span>
        ) : delta > 0 ? (
          <>
            <ArrowUpRight className="h-5 w-5 text-emerald-500" aria-hidden="true" />
            <span className="text-emerald-600 dark:text-emerald-400">+{delta}</span>
          </>
        ) : delta < 0 ? (
          <>
            <ArrowDownRight className="h-5 w-5 text-rose-500" aria-hidden="true" />
            <span className="text-rose-600 dark:text-rose-400">{delta}</span>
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
        : "text-amber-700 dark:text-amber-400";

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <h4 className={`text-xs font-semibold uppercase tracking-wider ${headerTone}`}>{title}</h4>
      {items.length === 0 ? (
        <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{emptyText}</p>
      ) : (
        <ul className="mt-3 space-y-2.5">
          {items.map((item) => (
            <li key={item.id} className="border-b border-slate-100 pb-2 last:border-b-0 dark:border-slate-800">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                {item.name}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{item.sub}</div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
