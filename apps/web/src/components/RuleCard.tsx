"use client";

import { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  HelpCircle,
  ShoppingBag,
  Wrench,
} from "lucide-react";
import type { RuleResult } from "@shopaudit/shared";

interface RuleCardProps {
  rule: RuleResult;
}

const SEVERITY_BADGE: Record<RuleResult["severity"], string> = {
  critical:
    "bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/70",
  high:
    "bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800/70",
  medium:
    "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70",
  low:
    "bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800/70",
};

const DIFFICULTY_LABEL: Record<RuleResult["difficulty"], string> = {
  easy: "Easy fix",
  moderate: "Moderate fix",
  hard: "Engineering fix",
};

export function RuleCard({ rule }: RuleCardProps) {
  const [expanded, setExpanded] = useState(rule.status === "fail" && rule.severity === "critical");

  const statusIcon =
    rule.status === "pass" ? (
      <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
    ) : rule.status === "fail" ? (
      <AlertCircle className="h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" aria-hidden="true" />
    ) : (
      <HelpCircle className="h-5 w-5 shrink-0 text-slate-400 dark:text-slate-500" aria-hidden="true" />
    );

  return (
    <div className="rounded-xl border border-slate-200 bg-white transition hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/90 dark:hover:border-slate-700">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="flex w-full items-start gap-3 p-4 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
      >
        <div className="mt-0.5">{statusIcon}</div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {rule.name}
            </h3>
            <span
              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${SEVERITY_BADGE[rule.severity]}`}
            >
              {rule.severity}
            </span>
            <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium capitalize text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              {rule.category}
            </span>
            <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-400">
              {DIFFICULTY_LABEL[rule.difficulty]}
            </span>
            {rule.manualReviewRequired && (
              <span className="inline-flex items-center rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700 dark:border-indigo-800/70 dark:bg-indigo-950/60 dark:text-indigo-300">
                Manual review note
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{rule.summary}</p>
          <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-mono">{rule.id}</span>
            {rule.checkedCount > 0 && (
              <span>
                Checked: {rule.checkedCount} · Passed: {rule.passedCount} · Failed: {rule.failedCount}
              </span>
            )}
          </div>
        </div>
        <div className="mt-0.5 text-slate-400">
          {expanded ? (
            <ChevronDown className="h-5 w-5" aria-hidden="true" />
          ) : (
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          )}
        </div>
      </button>

      {expanded && (
        <div className="border-t border-slate-200 px-4 py-4 text-sm dark:border-slate-800">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Why It Matters
              </h4>
              <p className="mt-1 leading-relaxed text-slate-700 dark:text-slate-300">
                {rule.whyItMatters}
              </p>

              {rule.status === "unknown" && rule.unknownReason && (
                <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300">
                  <strong>Why status is unknown:</strong> {rule.unknownReason}
                </div>
              )}

              {rule.manualReviewNote && (
                <div className="mt-3 rounded-lg border border-indigo-200 bg-indigo-50/70 p-3 text-xs text-indigo-900 dark:border-indigo-900 dark:bg-indigo-950/40 dark:text-indigo-200">
                  <strong>Manual Review Guidance:</strong> {rule.manualReviewNote}
                </div>
              )}
            </div>

            <div className="space-y-3">
              <div>
                <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
                  How to Fix
                </h4>
                <p className="mt-1 font-medium text-slate-800 dark:text-slate-200">
                  {rule.recommendation}
                </p>
                <ol className="mt-2 list-decimal space-y-1 pl-4 text-slate-700 dark:text-slate-300">
                  {rule.fixSteps.map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ol>
              </div>

              {rule.shopifyFixSteps && rule.shopifyFixSteps.length > 0 && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3 dark:border-emerald-900/70 dark:bg-emerald-950/30">
                  <h5 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                    <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
                    Shopify-Specific Steps
                  </h5>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-emerald-950 dark:text-emerald-200">
                    {rule.shopifyFixSteps.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>

          {rule.evidence.length > 0 && (
            <div className="mt-4">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Affected URLs & Evidence ({rule.evidence.length})
              </h4>
              <div className="mt-2 max-h-56 space-y-1.5 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                {rule.evidence.map((ev, idx) => (
                  <div
                    key={idx}
                    className="border-b border-slate-200/70 pb-1.5 last:border-b-0 last:pb-0 dark:border-slate-800/70"
                  >
                    <div className="break-all font-mono text-xs font-medium text-slate-800 dark:text-slate-200">
                      {ev.url}
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-400">{ev.detail}</div>
                    {ev.selector && (
                      <div className="mt-0.5 break-all font-mono text-[11px] text-slate-500">
                        Selector: {ev.selector}
                      </div>
                    )}
                    {ev.element && (
                      <div className="mt-0.5 break-all font-mono text-[11px] text-slate-500">
                        Asset: {ev.element}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="mt-3 flex justify-end">
            <a
              href={rule.docsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400"
            >
              Reference documentation
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
