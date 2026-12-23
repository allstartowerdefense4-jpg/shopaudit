"use client";
import { useMemo, useState } from "react";
import type { AuditReport } from "@shopaudit/shared";
import { Info, Search } from "lucide-react";
import { ComparisonView } from "./ComparisonView";
import { InventoryView } from "./InventoryView";
import { RuleCard } from "./RuleCard";
import { Measurements, Overview, PreviewTools } from "./ReportTools";
import { plan, priority } from "./fixGuide";

interface ReportDashboardProps {
  report: AuditReport;
  history: AuditReport[];
  isExampleReport?: boolean;
  completed: string[];
  onComplete: (ids: string[]) => void;
  saved: boolean;
}

const panels = {
  findings: "Findings",
  plan: "Action plan",
  inventory: "Inventory",
  preview: "Previews",
  performance: "Performance",
  pages: "Crawled pages",
  manual: "Coverage",
  compare: "Compare",
};
const filters = {
  category: {
    all: "All categories",
    seo: "SEO",
    shopify: "Shopify",
    performance: "Performance",
    accessibility: "Accessibility",
  },
  status: {
    all: "All statuses",
    fail: "Failing",
    pass: "Passing",
    unknown: "Unknown",
    not_applicable: "Not applicable",
  },
  severity: {
    all: "All severities",
    critical: "Critical",
    high: "High",
    medium: "Medium",
    low: "Low",
  },
  difficulty: { all: "All effort levels", easy: "Easy", moderate: "Moderate", hard: "Hard" },
  assessment: {
    all: "All assessments",
    confirmed: "Confirmed",
    heuristic: "Heuristic",
    recommendation: "Recommendation",
  },
};

function Findings({ report, technical }: { report: AuditReport; technical: boolean }) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Partial<Record<keyof typeof filters, string>>>({});
  const [sort, setSort] = useState("priority");
  const rules = useMemo(() => {
    const q = query.trim().toLowerCase();
    return report.rules
      .filter((r) => {
        if (
          (Object.keys(selected) as Array<keyof typeof filters>).some(
            (k) => selected[k] !== "all" && r[k] !== selected[k],
          )
        )
          return false;
        return (
          !q ||
          [
            r.id,
            r.name,
            r.summary,
            r.recommendation,
            ...r.affectedUrls,
            ...r.evidence.map((e) => e.detail),
          ].some((t) => t.toLowerCase().includes(q))
        );
      })
      .sort((a, b) =>
        sort === "name"
          ? a.name.localeCompare(b.name)
          : sort === "pages"
            ? b.affectedUrls.length - a.affectedUrls.length || priority(a, b)
            : priority(a, b),
      );
  }, [report, selected, query, sort]);
  return (
    <div className="space-y-3">
      <div className="panel grid gap-3 p-4">
        <div className="flex flex-wrap gap-2">
          <div className="relative min-w-0 flex-auto">
            <Search size={16} className="absolute top-3 left-3 muted" aria-hidden />
            <input
              type="search"
              aria-label="Search audit findings"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search findings, URLs or evidence"
              className="field w-full pl-9"
            />
          </div>
          <select
            aria-label="Sort findings"
            className="field"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            <option value="priority">Highest priority</option>
            <option value="pages">Most pages affected</option>
            <option value="name">Name A–Z</option>
          </select>
        </div>
        <div className="grid gap-2 min-[460px]:grid-cols-2 lg:grid-cols-5">
          {(Object.keys(filters) as Array<keyof typeof filters>).map((k) => (
            <select
              key={k}
              className="field"
              aria-label={`Filter by ${k}`}
              value={selected[k] ?? "all"}
              onChange={(e) => setSelected({ ...selected, [k]: e.target.value })}
            >
              {Object.entries(filters[k]).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p role="status" className="text-sm muted">
            Showing {rules.length} of {report.rules.length} checks
          </p>
          <button
            type="button"
            className="quiet text-xs underline"
            onClick={() => {
              setQuery("");
              setSelected({});
              setSort("priority");
            }}
          >
            Reset filters
          </button>
        </div>
      </div>
      {rules.length ? (
        rules.map((rule) => (
          <RuleCard key={rule.id} rule={rule} report={report} technical={technical} />
        ))
      ) : (
        <p className="panel p-7 text-center text-sm muted">
          No matching checks. Try a shorter search or reset the filters.
        </p>
      )}
    </div>
  );
}

function Pages({ report }: { report: AuditReport }) {
  return (
    <div className="panel overflow-x-auto" tabIndex={0} role="region" aria-label="Crawled pages">
      <table className="w-full text-left text-sm">
        <caption className="p-4 text-left text-xs muted">
          Public HTML responses. Load time is the crawler’s request duration, not a browser
          rendering metric.
        </caption>
        <thead className="bg-[var(--bg-canvas)]">
          <tr>
            {["URL", "Type", "HTTP", "HTML", "Images", "Third-party scripts", "Load"].map(
              (label) => (
                <th key={label} scope="col" className="px-4 py-3 whitespace-nowrap">
                  {label}
                </th>
              ),
            )}
          </tr>
        </thead>
        <tbody>
          {report.pages.map((p, index) => (
            <tr key={index} className="rule">
              <td className="min-w-56 px-4 py-3">
                {p.title && <div className="font-semibold">{p.title}</div>}
                <div className="text-xs muted">{p.finalUrl}</div>
              </td>
              <td className="px-4 py-3 capitalize">{p.pageType}</td>
              <td className="px-4 py-3">{p.statusCode || "N/A"}</td>
              <td className="px-4 py-3 whitespace-nowrap">{(p.htmlBytes / 1024).toFixed(1)} KiB</td>
              <td className="px-4 py-3">{p.imageCount}</td>
              <td className="px-4 py-3">{p.thirdPartyScripts}</td>
              <td className="px-4 py-3 whitespace-nowrap">{p.loadTimeMs} ms</td>
            </tr>
          ))}
        </tbody>
      </table>
      {!report.pages.length && (
        <p className="p-4 muted">No pages crawled. See Coverage for skipped requests.</p>
      )}
    </div>
  );
}

function Coverage({ report }: { report: AuditReport }) {
  const { crawl, score } = report;
  const unmeasured = report.rules.filter(
    (r) => r.status === "unknown" || r.status === "not_applicable",
  );
  return (
    <div className="grid items-start gap-4 text-sm leading-6 lg:grid-cols-2">
      <div className="panel space-y-3 p-5">
        <h3 className="text-lg font-semibold">Audit coverage</h3>
        <p>
          {crawl.pagesCrawled} pages crawled · {crawl.pageLimit} page limit ·{" "}
          {score.coveragePercent}% of applicable checks evaluated
        </p>
        <p className="muted">
          Sitemap: {crawl.sitemapFound ? `${crawl.sitemapUrlsCount} URLs listed` : "not found"} ·
          Robots file: {crawl.robotsTxtFound ? "found" : "not found"} · Browser:{" "}
          {crawl.playwrightUsed ? "used" : crawl.playwrightSkippedReason || "not used"}
        </p>
        <h4 className="rule pt-3 font-semibold">Limitations</h4>
        <ul className="list-disc space-y-2 pl-4 muted">
          {report.limitations.map((limit, i) => (
            <li key={i}>{limit}</li>
          ))}
        </ul>
        <details className="rule pt-3">
          <summary className="font-semibold">
            Shopify signals ({report.shopify.signals.length})
          </summary>
          <ul className="mt-2 list-disc pl-4 muted">
            {report.shopify.signals.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </details>
        <details className="rule pt-3">
          <summary className="font-semibold">
            Skipped or blocked URLs ({crawl.blockedOrSkippedUrls.length})
          </summary>
          <ul className="mt-3 max-h-72 space-y-2 overflow-auto muted">
            {crawl.blockedOrSkippedUrls.map((s, i) => (
              <li key={i}>
                {s.url} · {s.reason}
              </li>
            ))}
          </ul>
        </details>
      </div>
      <div className="space-y-4">
        <div className="panel space-y-3 p-5">
          <h3 className="text-lg font-semibold">Unknown and inapplicable ({unmeasured.length})</h3>
          {unmeasured.map((r) => (
            <div key={r.id} className="rule pt-2">
              <h4 className="font-semibold">
                {r.name} · {r.status === "unknown" ? "Unknown" : "N/A"}
              </h4>
              <p className="muted">{r.unknownReason || r.summary}</p>
            </div>
          ))}
        </div>
        <div className="panel space-y-3 p-5">
          <h3 className="text-lg font-semibold">Manual checks ({report.manualChecks.length})</h3>
          {report.manualChecks.map((m) => (
            <div key={m.id} className="rule pt-3">
              <h4 className="font-semibold">
                {m.title} {m.wcagRef}
              </h4>
              <p className="muted">{m.reason}</p>
              <p>
                <strong>Verify:</strong> {m.howToVerify}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ReportDashboard({
  report,
  history,
  isExampleReport = false,
  completed,
  onComplete,
  saved,
}: ReportDashboardProps) {
  const [section, setSection] = useState<keyof typeof panels>("findings");
  const [technical, setTechnical] = useState(false);
  const tasks = useMemo(() => plan(report.rules), [report.rules]);
  return (
    <section className="animate-fade-slide space-y-4" aria-label="Audit report results">
      {isExampleReport && (
        <p className="flex items-center gap-2 rounded-xl bg-[var(--tint)] p-4 text-sm accent">
          <Info size={17} className="shrink-0" aria-hidden />
          <span>
            <strong>Illustrative example report.</strong> This sample uses fixture data, not
            measurements from a live store.
          </span>
        </p>
      )}
      <Overview report={report} example={isExampleReport} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav className="flex flex-wrap gap-1" aria-label="Report sections">
          {(Object.keys(panels) as Array<keyof typeof panels>).map((k) => (
            <button
              key={k}
              type="button"
              className="quiet choice px-2.5"
              aria-pressed={section === k}
              onClick={() => setSection(k)}
            >
              {panels[k]}
            </button>
          ))}
        </nav>
        {(section === "findings" || section === "plan") && (
          <div role="group" aria-label="Finding detail" className="panel flex rounded-xl p-1">
            {[false, true].map((value) => (
              <button
                key={String(value)}
                type="button"
                className="quiet min-h-8 rounded-lg px-2 text-xs"
                aria-pressed={technical === value}
                onClick={() => setTechnical(value)}
              >
                {value ? "Developer" : "Merchant"}
              </button>
            ))}
          </div>
        )}
      </div>
      {section === "findings" && <Findings report={report} technical={technical} />}
      {section === "plan" && (
        <div className="space-y-3">
          <div className="panel p-5">
            <h3 className="text-lg font-semibold">
              Action plan · {tasks.filter((r) => completed.includes(r.id)).length} of {tasks.length}{" "}
              done
            </h3>
            <p className="mt-1 text-sm leading-6 muted">
              Prerequisites first, then severity, assessment type, affected pages and effort.{" "}
              {saved
                ? "Your checklist is stored with this report in this browser."
                : "This checklist is temporary."}{" "}
              Marking a task done does not change the score. Rerun the audit to verify fixes.
            </p>
          </div>
          {!tasks.length && (
            <p className="panel p-5 text-sm muted">
              No failing checks. Review coverage and manual checks before drawing conclusions.
            </p>
          )}
          {tasks.map((rule) => (
            <RuleCard
              key={rule.id}
              rule={rule}
              report={report}
              technical={technical}
              done={completed.includes(rule.id)}
              onToggle={() =>
                onComplete(
                  completed.includes(rule.id)
                    ? completed.filter((k) => k !== rule.id)
                    : [...completed, rule.id],
                )
              }
            />
          ))}
        </div>
      )}
      {section === "inventory" && (
        <div className="panel p-4">
          <InventoryView report={report} />
        </div>
      )}
      {section === "performance" && <Measurements report={report} />}
      {section === "preview" && <PreviewTools report={report} />}
      {section === "pages" && <Pages report={report} />}
      {section === "manual" && <Coverage report={report} />}
      {section === "compare" && <ComparisonView currentReport={report} history={history} />}
    </section>
  );
}
