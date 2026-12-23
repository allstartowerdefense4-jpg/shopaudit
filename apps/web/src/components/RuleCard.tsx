"use client";
import { useId, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Copy,
  ExternalLink,
  HelpCircle,
  MinusCircle,
} from "lucide-react";
import type { AuditReport, RuleResult } from "@shopaudit/shared";
import { fixGuide } from "./fixGuide";
import { buildTesterTicket } from "../lib/testerTicket";

const badges = {
  critical: "bg-rose-100 text-rose-900 dark:bg-rose-950 dark:text-rose-200",
  high: "bg-orange-100 text-orange-900 dark:bg-orange-950 dark:text-orange-200",
  medium: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
  low: "bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200",
};
const statuses = {
  pass: { title: "Passed", icon: CheckCircle2, color: "accent" },
  fail: { title: "Failed", icon: AlertCircle, color: "text-rose-700 dark:text-rose-300" },
  not_applicable: { title: "Not applicable", icon: MinusCircle, color: "muted" },
  unknown: { title: "Unknown", icon: HelpCircle, color: "muted" },
};

export function CopyButton({ value, label }: { value: string; label: string }) {
  const [state, setState] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setState("Copied");
    } catch {
      setState("Select and copy the text manually.");
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className="btn text-xs" onClick={copy}>
        <Copy size={14} aria-hidden />
        {label}
      </button>
      <span role="status" className="text-xs muted">
        {state}
      </span>
    </div>
  );
}

export function RuleCard({
  rule,
  report,
  technical = false,
  done,
  onToggle,
}: {
  rule: RuleResult;
  report: AuditReport;
  technical?: boolean;
  done?: boolean;
  onToggle?: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  const guide = fixGuide(rule);
  const ticket = expanded ? buildTesterTicket(report, rule) : null;
  const { title, icon: Icon, color } = statuses[rule.status];
  const failing = rule.status === "fail";
  const urls = [...new Set(rule.affectedUrls)];
  const evidence = rule.evidence
    .map((e) =>
      [e.url, e.detail, e.selector, e.element, e.value].filter((v) => v !== undefined).join(" · "),
    )
    .join("\n");
  const snippet = [
    rule.name,
    rule.summary,
    ...urls,
    guide.where,
    rule.recommendation,
    ...rule.fixSteps,
    guide.verify,
  ].join("\n");

  return (
    <article className="panel">
      <h3>
        <button
          type="button"
          className="flex w-full items-start gap-3 rounded-2xl p-4 text-left hover:bg-[var(--bg-canvas)] sm:p-5"
          aria-expanded={expanded}
          aria-controls={id}
          onClick={() => setExpanded(!expanded)}
        >
          <Icon size={19} className={`mt-0.5 shrink-0 ${color}`} aria-hidden />
          <span className="min-w-0 flex-1 tracking-normal">
            <span className="flex flex-wrap items-center gap-2 text-xs">
              <span className={`font-semibold ${color}`}>{title}</span>
              {failing && (
                <span
                  className={`rounded-md px-2 py-0.5 font-medium capitalize ${badges[rule.severity]}`}
                >
                  {rule.severity}
                </span>
              )}
              <span className="capitalize muted">
                {rule.category === "seo" ? "SEO" : rule.category}
              </span>
              {rule.assessment && <span className="capitalize muted">{rule.assessment}</span>}
              {failing && <span className="muted">Effort: {rule.difficulty}</span>}
              {rule.manualReviewRequired && <span className="muted">Manual review</span>}
              {done && <span className="accent">Marked done</span>}
            </span>
            <span className="mt-1.5 block text-base font-semibold tracking-tight">{rule.name}</span>
            <span className="mt-1 block text-sm leading-6 muted">{rule.summary}</span>
            {technical && (
              <span className="mt-1 block font-mono text-xs muted">
                {rule.id} · {rule.checkedCount} checked · {rule.passedCount} passed ·{" "}
                {rule.failedCount} failed
              </span>
            )}
          </span>
          <ChevronDown
            size={17}
            aria-hidden
            className={`mt-1 shrink-0 transition-transform ${expanded ? "rotate-180" : ""}`}
          />
        </button>
      </h3>
      {onToggle && (
        <label className="mx-4 mb-4 inline-flex items-center gap-2 text-sm sm:mx-5">
          <input
            type="checkbox"
            className="size-4"
            checked={!!done}
            onChange={onToggle}
            aria-label={`Mark ${rule.name} done`}
          />
          Mark done
        </label>
      )}
      <div id={id} hidden={!expanded}>
        {expanded && (
          <div className="rule space-y-4 p-4 text-sm leading-6 sm:p-5">
            <div className="grid gap-5 md:grid-cols-2">
              <div className="min-w-0 space-y-3">
                <div>
                  <h4 className="font-semibold">Why it matters</h4>
                  <p className="muted">{rule.whyItMatters}</p>
                </div>
                {rule.unknownReason && (
                  <p>
                    <strong>Why unmeasured:</strong> {rule.unknownReason}
                  </p>
                )}
                {rule.manualReviewNote && (
                  <p>
                    <strong>Manual review:</strong> {rule.manualReviewNote}
                  </p>
                )}
                <div>
                  <h4 className="font-semibold">How to reproduce</h4>
                  <p className="muted">{guide.reproduce}</p>
                </div>
                {failing && (
                  <div>
                    <h4 className="font-semibold">Affected pages ({urls.length})</h4>
                    {urls.length ? (
                      <ul className="mt-1 max-h-48 space-y-1 overflow-auto font-mono text-xs muted">
                        {urls.map((u) => (
                          <li key={u}>{u}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="muted">No individual URL recorded. Check the evidence below.</p>
                    )}
                  </div>
                )}
              </div>
              {failing ? (
                <div className="min-w-0 rounded-xl bg-[var(--tint)] p-4">
                  <h4 className="font-semibold accent">How to fix it in Shopify</h4>
                  <p className="mt-1">{guide.where}</p>
                  <p className="mt-1 text-xs leading-5 muted">{guide.owner}</p>
                  <p className="mt-3 font-semibold">{rule.recommendation}</p>
                  <ol className="mt-1 list-decimal space-y-1 pl-5">
                    {rule.fixSteps.map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ol>
                  <p className="mt-3">
                    <strong>Verify:</strong> {guide.verify}
                  </p>
                  <a
                    href={guide.source}
                    rel="noopener noreferrer"
                    target="_blank"
                    className="mt-2 inline-flex items-center gap-1 text-xs font-semibold accent underline"
                  >
                    Shopify documentation <ExternalLink size={13} aria-hidden />
                  </a>
                </div>
              ) : (
                <div>
                  <h4 className="font-semibold">What this check covers</h4>
                  <p className="muted">{rule.description}</p>
                </div>
              )}
            </div>
            {failing && guide.example && (
              <details open={technical} className="rounded-xl bg-[var(--bg-canvas)] p-3">
                <summary className="font-semibold">Liquid example</summary>
                <p className="my-2 muted">
                  Adapt to your theme on a test copy. Check for existing output before adding
                  markup.
                </p>
                <pre className="overflow-x-auto rounded-lg bg-slate-950 p-3 text-xs text-white">
                  <code>{guide.example}</code>
                </pre>
              </details>
            )}
            <details open={technical} className="rule pt-3">
              <summary className="font-semibold">
                Technical evidence ({rule.evidence.length})
              </summary>
              <p className="my-2 font-mono text-xs muted">
                {rule.id} · Checked {rule.checkedCount} · Passed {rule.passedCount} · Failed{" "}
                {rule.failedCount}
              </p>
              {evidence ? (
                <>
                  <pre className="mb-3 max-h-64 overflow-auto rounded-xl bg-[var(--bg-canvas)] p-4 font-mono text-xs leading-6 whitespace-pre-wrap">
                    {evidence}
                  </pre>
                  <CopyButton value={evidence} label="Copy evidence" />
                </>
              ) : (
                <p className="muted">No evidence items were recorded.</p>
              )}
            </details>
            {ticket && (
              <details className="rule pt-3">
                <summary className="font-semibold">Privacy-safe tester ticket</summary>
                <p className="my-2 muted">
                  Preview only the allowlisted fields below. No store URLs or evidence are included.
                  Add only sanitized details before sharing. Nothing is submitted automatically.
                </p>
                <textarea
                  aria-label="Tester ticket preview"
                  className="field mb-3 w-full resize-y font-mono text-xs"
                  rows={12}
                  readOnly
                  value={ticket}
                />
                <CopyButton label="Copy tester ticket" value={ticket} />
              </details>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              {failing && <CopyButton label="Copy fix" value={snippet} />}
              <a
                href={rule.docsUrl}
                rel="noopener noreferrer"
                target="_blank"
                className="inline-flex items-center gap-1 text-xs font-semibold accent underline"
              >
                Rule reference <ExternalLink size={13} aria-hidden />
              </a>
            </div>
          </div>
        )}
      </div>
    </article>
  );
}
