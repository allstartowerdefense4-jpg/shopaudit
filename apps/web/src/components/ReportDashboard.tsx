"use client";

import { useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  FileJson,
  FileSpreadsheet,
  FileText,
  Globe,
  Info,
  Search,
  ShieldCheck,
  ShoppingBag,
} from "lucide-react";
import type {
  AuditCategory,
  AuditReport,
  RuleSeverity,
  RuleStatus,
} from "@shopaudit/shared";
import {
  downloadPdfFromServer,
  exportCsvFromClient,
  exportJsonFromClient,
} from "@/lib/clientExports";
import { ComparisonView } from "./ComparisonView";
import { RuleCard } from "./RuleCard";
import { ScoreGauge } from "./ScoreGauge";

interface ReportDashboardProps {
  report: AuditReport;
  history: AuditReport[];
  isExampleReport?: boolean;
}

type ActiveTab = "findings" | "pages" | "manual" | "compare";

const SEVERITY_ORDER: Record<RuleSeverity, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
};

const STATUS_ORDER: Record<RuleStatus, number> = {
  fail: 0,
  unknown: 1,
  pass: 2,
};

export function ReportDashboard({
  report,
  history,
  isExampleReport = false,
}: ReportDashboardProps) {
  const [tab, setTab] = useState<ActiveTab>("findings");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<AuditCategory | "all">("all");
  const [statusFilter, setStatusFilter] = useState<RuleStatus | "all">("all");
  const [severityFilter, setSeverityFilter] = useState<RuleSeverity | "all">("all");
  const [showMethodology, setShowMethodology] = useState(false);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const filteredRules = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...report.rules]
      .filter((r) => {
        if (categoryFilter !== "all" && r.category !== categoryFilter) return false;
        if (statusFilter !== "all" && r.status !== statusFilter) return false;
        if (severityFilter !== "all" && r.severity !== severityFilter) return false;
        if (q) {
          const hay = `${r.id} ${r.name} ${r.summary} ${r.affectedUrls.join(" ")}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const sDiff = STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
        if (sDiff !== 0) return sDiff;
        return SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity];
      });
  }, [report.rules, search, categoryFilter, statusFilter, severityFilter]);

  async function handlePdfDownload() {
    setPdfLoading(true);
    setExportError(null);
    try {
      await downloadPdfFromServer(report);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : "Failed to download PDF.");
    } finally {
      setPdfLoading(false);
    }
  }

  return (
    <section className="animate-fade-slide space-y-6" aria-label="Audit report results">
      {isExampleReport && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-800/80 dark:bg-amber-950/40 dark:text-amber-200">
          <Info className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div>
            <strong>Illustrative Example Report:</strong> You are viewing a static sample report
            from <code className="font-mono text-xs">/examples/sample-report.json</code> to preview
            the interface. Enter any live public Shopify URL above to run a real audit.
          </div>
        </div>
      )}

      {/* Report Header + Export Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                {report.finalUrl}
              </span>
              {report.shopify.isShopify ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                  <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
                  Shopify ({report.shopify.confidence} confidence)
                  {report.shopify.themeName ? ` · ${report.shopify.themeName}` : ""}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                  Non-Shopify or unconfirmed platform
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Audited {new Date(report.createdAt).toLocaleString()} · {report.crawl.pagesCrawled} page(s)
              crawled in {(report.crawl.durationMs / 1000).toFixed(1)}s · Coverage{" "}
              {report.score.coveragePercent}% · Playwright{" "}
              {report.crawl.playwrightUsed ? "enabled" : "skipped"}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePdfDownload}
              disabled={pdfLoading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              {pdfLoading ? "Generating PDF..." : "Export PDF"}
            </button>
            <button
              type="button"
              onClick={() => exportJsonFromClient(report)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <FileJson className="h-3.5 w-3.5" aria-hidden="true" />
              JSON
            </button>
            <button
              type="button"
              onClick={() => exportCsvFromClient(report)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
              CSV
            </button>
          </div>
        </div>

        {exportError && (
          <p className="mt-2 text-xs text-rose-600 dark:text-rose-400">{exportError}</p>
        )}

        {/* Score Overview Grid */}
        <div className="mt-6 grid gap-6 lg:grid-cols-[200px_1fr]">
          <div className="flex flex-col items-center justify-center rounded-xl border border-slate-100 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-950/50">
            <ScoreGauge score={report.score.overall} />
            <div className="mt-3 flex flex-wrap justify-center gap-2 text-[11px]">
              <span className="rounded bg-rose-100 px-1.5 py-0.5 font-medium text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                {report.score.countsByStatus.fail} fail
              </span>
              <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-medium text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                {report.score.countsByStatus.pass} pass
              </span>
              <span className="rounded bg-slate-200 px-1.5 py-0.5 font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                {report.score.countsByStatus.unknown} unknown
              </span>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {Object.values(report.score.categories).map((cat) => (
              <div
                key={cat.category}
                className="flex flex-col justify-between rounded-xl border border-slate-100 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/40"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {cat.label}
                  </span>
                  <span className="text-lg font-bold text-slate-900 dark:text-slate-100">
                    {cat.score !== null ? `${cat.score}/100` : "N/A"}
                  </span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      cat.score === null
                        ? "bg-slate-400"
                        : cat.score >= 85
                          ? "bg-emerald-500"
                          : cat.score >= 60
                            ? "bg-amber-500"
                            : "bg-rose-500"
                    }`}
                    style={{ width: `${cat.score ?? 0}%` }}
                  />
                </div>
                <div className="mt-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>
                    {cat.passedRules} pass · {cat.failedRules} fail · {cat.unknownRules} unknown
                  </span>
                  <span>Weight: {Math.round(cat.weight * 100)}%</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Core Web Vitals Strip + Scoring Disclosure */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 text-xs dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-4 text-slate-600 dark:text-slate-300">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
              <Activity className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              Core Web Vitals ({report.coreWebVitals.source.replace("_", " ")}):
            </span>
            <span>
              LCP:{" "}
              <strong>
                {report.coreWebVitals.lcpMs !== undefined
                  ? `${report.coreWebVitals.lcpMs} ms`
                  : "N/A"}
              </strong>
            </span>
            <span>
              CLS:{" "}
              <strong>
                {report.coreWebVitals.cls !== undefined ? report.coreWebVitals.cls : "N/A"}
              </strong>
            </span>
            <span>
              FCP:{" "}
              <strong>
                {report.coreWebVitals.fcpMs !== undefined
                  ? `${report.coreWebVitals.fcpMs} ms`
                  : "N/A"}
              </strong>
            </span>
            <span>
              TTFB:{" "}
              <strong>
                {report.coreWebVitals.ttfbMs !== undefined
                  ? `${report.coreWebVitals.ttfbMs} ms`
                  : "N/A"}
              </strong>
            </span>
          </div>

          <button
            type="button"
            onClick={() => setShowMethodology((s) => !s)}
            className="text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400"
          >
            {showMethodology ? "Hide scoring methodology" : "How scores are calculated"}
          </button>
        </div>

        {showMethodology && (
          <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300">
            <p>
              <strong>Methodology v{report.score.methodologyVersion}:</strong>{" "}
              {report.score.formulaDescription}
            </p>
            {report.coreWebVitals.note && (
              <p className="mt-1.5 text-slate-500 dark:text-slate-400">
                <strong>Web Vitals note:</strong> {report.coreWebVitals.note}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Sub-navigation tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2 dark:border-slate-800" role="tablist">
        {(
          [
            { id: "findings", label: `Findings (${report.rules.length})` },
            { id: "pages", label: `Crawled Pages (${report.pages.length})` },
            {
              id: "manual",
              label: `Manual Review & Limits (${report.manualChecks.length})`,
            },
            { id: "compare", label: "Before & After Compare" },
          ] as Array<{ id: ActiveTab; label: string }>
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              tab === item.id
                ? "bg-slate-900 text-white dark:bg-emerald-600 dark:text-white"
                : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {tab === "findings" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
            <div className="relative min-w-[220px] flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search rules, URLs, or rule IDs..."
                aria-label="Search audit findings"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as AuditCategory | "all")}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="all">All categories</option>
              <option value="seo">SEO</option>
              <option value="shopify">Shopify</option>
              <option value="performance">Performance</option>
              <option value="accessibility">Accessibility</option>
            </select>

            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as RuleStatus | "all")}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="all">All statuses</option>
              <option value="fail">Failing</option>
              <option value="pass">Passing</option>
              <option value="unknown">Unknown</option>
            </select>

            <select
              aria-label="Filter by severity"
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value as RuleSeverity | "all")}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="all">All severities</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>

          {filteredRules.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
              No rules match your current search and filter criteria.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredRules.map((rule) => (
                <RuleCard key={rule.id} rule={rule} />
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "pages" && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
              <tr>
                <th className="px-4 py-3 font-semibold">URL</th>
                <th className="px-4 py-3 font-semibold">Type</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">HTML Size</th>
                <th className="px-4 py-3 font-semibold">Images</th>
                <th className="px-4 py-3 font-semibold">3P Scripts</th>
                <th className="px-4 py-3 font-semibold">Load</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {report.pages.map((p) => (
                <tr key={p.finalUrl} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="max-w-xs truncate px-4 py-3 font-mono text-slate-800 dark:text-slate-200">
                    {p.finalUrl}
                  </td>
                  <td className="px-4 py-3 capitalize">{p.pageType}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono ${
                        p.statusCode < 400
                          ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                          : "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                      }`}
                    >
                      {p.statusCode}
                    </span>
                  </td>
                  <td className="px-4 py-3">{Math.round(p.htmlBytes / 1024)} KB</td>
                  <td className="px-4 py-3">{p.imageCount}</td>
                  <td className="px-4 py-3">{p.thirdPartyScripts}</td>
                  <td className="px-4 py-3">{p.loadTimeMs} ms</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "manual" && (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <ClipboardCheck className="h-4 w-4 text-indigo-500" aria-hidden="true" />
              Checks Requiring Manual Review
            </h3>
            <div className="mt-3 space-y-3">
              {report.manualChecks.map((mc) => (
                <div
                  key={mc.id}
                  className="rounded-lg border border-slate-100 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-950/60"
                >
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    {mc.title}
                    {mc.wcagRef ? ` (${mc.wcagRef})` : ""}
                  </div>
                  <p className="mt-1 text-slate-600 dark:text-slate-400">{mc.reason}</p>
                  <p className="mt-1 text-slate-800 dark:text-slate-200">
                    <strong>How to verify:</strong> {mc.howToVerify}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                <AlertTriangle className="h-4 w-4 text-amber-500" aria-hidden="true" />
                Audit Scope & Honest Limitations
              </h3>
              <ul className="mt-3 list-disc space-y-2 pl-4 text-xs text-slate-600 dark:text-slate-300">
                {report.limitations.map((lim, i) => (
                  <li key={i}>{lim}</li>
                ))}
              </ul>
            </div>

            {report.crawl.blockedOrSkippedUrls.length > 0 && (
              <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  <ShieldCheck className="h-4 w-4 text-slate-500" aria-hidden="true" />
                  Skipped or Blocked URLs ({report.crawl.blockedOrSkippedUrls.length})
                </h3>
                <ul className="mt-2 max-h-48 space-y-1 overflow-y-auto text-xs text-slate-600 dark:text-slate-400">
                  {report.crawl.blockedOrSkippedUrls.map((item, i) => (
                    <li key={i} className="break-all font-mono">
                      {item.url} — {item.reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                <CheckCircle2 className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                Shopify Signals Inspected
              </h3>
              <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-slate-600 dark:text-slate-300">
                {report.shopify.signals.length > 0 ? (
                  report.shopify.signals.map((s, i) => <li key={i}>{s}</li>)
                ) : (
                  <li>No Shopify platform markers were identified on the homepage.</li>
                )}
              </ul>
            </div>
          </div>
        </div>
      )}

      {tab === "compare" && <ComparisonView currentReport={report} history={history} />}
    </section>
  );
}
