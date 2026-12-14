"use client";

import { useEffect, useState } from "react";
import {
  Accessibility,
  AlertCircle,
  Clock,
  Code2,
  Gauge,
  History,
  Loader2,
  Search,
  Shield,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Terminal,
  Trash2,
  X,
} from "lucide-react";
import type { AuditProgressEvent, AuditReport } from "@shopaudit/shared";
import { ReportDashboard } from "@/components/ReportDashboard";
import { ThemeToggle } from "@/components/ThemeToggle";
import {
  clearAuditHistory,
  deleteAuditFromHistory,
  loadAuditHistory,
  saveAuditToHistory,
} from "@/lib/history";
import { EXAMPLE_SAMPLE_REPORT } from "@/lib/sampleReport";

export default function HomePage() {
  const [urlInput, setUrlInput] = useState("");
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [maxPages, setMaxPages] = useState(10);
  const [useBrowser, setUseBrowser] = useState(true);
  const [psiKey, setPsiKey] = useState("");

  const [loading, setLoading] = useState(false);
  const [progressEvents, setProgressEvents] = useState<AuditProgressEvent[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [report, setReport] = useState<AuditReport | null>(null);
  const [isExample, setIsExample] = useState(false);
  const [history, setHistory] = useState<AuditReport[]>([]);
  const [showHistory, setShowHistory] = useState(false);

  useEffect(() => {
    setHistory(loadAuditHistory());
  }, []);

  async function handleRunAudit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = urlInput.trim();
    if (!trimmed) {
      setError("Please enter a public storefront URL (for example, https://yourstore.com).");
      return;
    }

    setLoading(true);
    setError(null);
    setProgressEvents([{ stage: "validating", message: "Starting storefront audit..." }]);

    try {
      const res = await fetch("/api/audit?stream=1", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/x-ndjson",
        },
        body: JSON.stringify({
          url: trimmed,
          maxPages,
          useBrowser,
          pageSpeedApiKey: psiKey.trim() || undefined,
        }),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error((body as { error?: string }).error ?? `Request failed (${res.status}).`);
      }

      if (!res.body) {
        throw new Error("Server returned an empty stream.");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let finalReport: AuditReport | null = null;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          const clean = line.trim();
          if (!clean) continue;
          const msg = JSON.parse(clean) as
            | { type: "progress"; event: AuditProgressEvent }
            | { type: "result"; report: AuditReport }
            | { type: "error"; error: string };

          if (msg.type === "progress") {
            setProgressEvents((prev) => [...prev.slice(-5), msg.event]);
          } else if (msg.type === "error") {
            throw new Error(msg.error);
          } else if (msg.type === "result") {
            finalReport = msg.report;
          }
        }
      }

      if (!finalReport) {
        throw new Error("Audit ended without returning a report.");
      }

      setReport(finalReport);
      setIsExample(false);
      setHistory(saveAuditToHistory(finalReport));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to complete audit.");
    } finally {
      setLoading(false);
    }
  }

  function handleLoadExample() {
    setError(null);
    setReport(EXAMPLE_SAMPLE_REPORT);
    setIsExample(true);
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#090d16] dark:text-slate-100">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-emerald-600 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to content
      </a>

      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md dark:border-slate-800/80 dark:bg-[#090d16]/85">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
              <ShoppingBag className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-bold tracking-tight">ShopAudit</span>
                <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300">
                  MIT Open Source
                </span>
              </div>
              <p className="hidden text-[11px] text-slate-500 sm:block dark:text-slate-400">
                Shopify SEO, Performance & Accessibility Auditor
              </p>
            </div>
          </div>

          <nav className="flex items-center gap-2 sm:gap-3" aria-label="Primary navigation">
            <a
              href="#features"
              className="hidden rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 sm:inline-block dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Checks
            </a>
            <a
              href="#cli"
              className="hidden rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 sm:inline-block dark:text-slate-300 dark:hover:bg-slate-800"
            >
              CLI & Library
            </a>
            <a
              href="#security"
              className="hidden rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 sm:inline-block dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Security
            </a>
            <button
              type="button"
              onClick={() => setShowHistory((s) => !s)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <History className="h-3.5 w-3.5" aria-hidden="true" />
              History ({history.length})
            </button>
            <ThemeToggle />
          </nav>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
        {/* Hero & URL Form */}
        <section className="mx-auto max-w-3xl text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-600 shadow-xs dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
            <Shield className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            Free, local-first, no login required · Public storefront analysis only
          </div>
          <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl dark:text-white">
            Actionable audits for public Shopify storefronts
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-300">
            Inspect SEO metadata, Product JSON-LD, image optimization, third-party script bloat,
            and WCAG accessibility with transparent scoring and Shopify-specific fix instructions.
          </p>

          <form
            onSubmit={handleRunAudit}
            className="mt-7 rounded-2xl border border-slate-200 bg-white p-3 text-left shadow-sm dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://example-shopify-store.com"
                  aria-label="Public Shopify store URL"
                  disabled={loading}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:bg-slate-900"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Auditing...
                  </>
                ) : (
                  "Run Audit"
                )}
              </button>
            </div>

            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 px-1">
              <button
                type="button"
                onClick={() => setShowAdvanced((s) => !s)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                {showAdvanced ? "Hide options" : "Audit options"}
              </button>

              <button
                type="button"
                onClick={handleLoadExample}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Preview illustrative example report
              </button>
            </div>

            {showAdvanced && (
              <div className="mt-3 grid gap-3 border-t border-slate-100 pt-3 sm:grid-cols-3 dark:border-slate-800">
                <div>
                  <label
                    htmlFor="max-pages-input"
                    className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                  >
                    Max Pages (1–20)
                  </label>
                  <input
                    id="max-pages-input"
                    type="number"
                    min={1}
                    max={20}
                    value={maxPages}
                    onChange={(e) =>
                      setMaxPages(Math.max(1, Math.min(20, Number(e.target.value) || 10)))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>

                <div>
                  <label
                    htmlFor="psi-key-input"
                    className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                  >
                    PageSpeed API Key (Optional)
                  </label>
                  <input
                    id="psi-key-input"
                    type="password"
                    value={psiKey}
                    onChange={(e) => setPsiKey(e.target.value)}
                    placeholder="Optional Google PSI key"
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>

                <div className="flex items-end pb-1">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={useBrowser}
                      onChange={(e) => setUseBrowser(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                    />
                    Run Chromium + axe-core checks
                  </label>
                </div>
              </div>
            )}
          </form>

          {/* Real streaming progress log (no fake percentage bars) */}
          {loading && progressEvents.length > 0 && (
            <div
              role="status"
              aria-live="polite"
              className="mt-4 rounded-xl border border-slate-200 bg-white p-4 text-left text-xs dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-200">
                <Loader2 className="h-4 w-4 animate-spin text-emerald-600" aria-hidden="true" />
                Live Audit Activity
              </div>
              <ul className="mt-2 space-y-1 font-mono text-[11px] text-slate-600 dark:text-slate-400">
                {progressEvents.map((ev, idx) => (
                  <li key={idx}>
                    [{ev.stage}] {ev.message}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-left text-sm text-rose-900 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}
        </section>

        {/* Local History Panel */}
        {showHistory && (
          <section
            aria-label="Local audit history"
            className="mx-auto mt-8 max-w-5xl rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold">Local Audit History (Browser Storage)</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Stored locally in your browser via localStorage — never uploaded to an external database.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {history.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      clearAuditHistory();
                      setHistory([]);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Clear all
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowHistory(false)}
                  aria-label="Close history panel"
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {history.length === 0 ? (
              <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
                No local audits saved yet. Run an audit above to save it automatically.
              </p>
            ) : (
              <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {history.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setReport(item);
                        setIsExample(false);
                        setShowHistory(false);
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {new URL(item.finalUrl).hostname}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        {new Date(item.createdAt).toLocaleDateString()} · Score:{" "}
                        <strong>{item.score.overall ?? "N/A"}</strong>
                      </div>
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete audit for ${item.finalUrl}`}
                      onClick={() => setHistory(deleteAuditFromHistory(item.id))}
                      className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-rose-600 dark:hover:bg-slate-800"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Active Report View */}
        {report && (
          <div className="mt-10">
            <ReportDashboard report={report} history={history} isExampleReport={isExample} />
          </div>
        )}

        {/* Feature & Architecture Overview */}
        <section id="features" className="mt-16 space-y-6">
          <div className="text-center">
            <h2 className="text-2xl font-bold tracking-tight">Four focused audit pillars</h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Every rule reports exact evidence, pass/fail/unknown status, and actionable Shopify fixes.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <FeatureCard
              icon={<Search className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />}
              title="SEO Auditor"
              items={[
                "Unique titles & meta descriptions",
                "Heading hierarchy (H1–H6)",
                "Canonical URL & indexability checks",
                "robots.txt, sitemap & broken links",
              ]}
            />
            <FeatureCard
              icon={<Gauge className="h-5 w-5 text-sky-600 dark:text-sky-400" />}
              title="Performance Auditor"
              items={[
                "Image payload & WebP/AVIF checks",
                "Lazy loading & CLS dimensions",
                "Render-blocking scripts & CSS",
                "3P app bloat & Core Web Vitals",
              ]}
            />
            <FeatureCard
              icon={<ShoppingBag className="h-5 w-5 text-amber-600 dark:text-amber-400" />}
              title="Shopify Auditor"
              items={[
                "Platform & theme signal detection",
                "Product & availability JSON-LD",
                "Collection SEO & policy page links",
                "Thin/duplicate product descriptions",
              ]}
            />
            <FeatureCard
              icon={<Accessibility className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />}
              title="Accessibility Auditor"
              items={[
                "Automated WCAG 2.1 via axe-core",
                "Image alt & form input labels",
                "Landmarks, lang & pinch-zoom",
                "Explicit manual review checklist",
              ]}
            />
          </div>
        </section>

        {/* CLI & Library Section */}
        <section
          id="cli"
          className="mt-12 grid gap-6 rounded-2xl border border-slate-200 bg-white p-6 md:grid-cols-2 dark:border-slate-800 dark:bg-slate-900"
        >
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              <Terminal className="h-4 w-4" aria-hidden="true" />
              Three ways to use ShopAudit
            </div>
            <h2 className="mt-2 text-xl font-bold">Web Dashboard, CLI, and TypeScript Library</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              The core auditing engine (<code className="font-mono text-xs">@shopaudit/core</code>)
              runs independently of the website, so you can integrate audits into CI pipelines,
              generate PDF/JSON/CSV reports locally, or self-host the dashboard.
            </p>
          </div>
          <div className="space-y-2 rounded-xl bg-slate-950 p-4 font-mono text-xs text-slate-200">
            <div className="text-slate-400"># Run an interactive terminal audit</div>
            <div>npx shopaudit https://example.com</div>
            <div className="pt-2 text-slate-400"># Output JSON for CI pipelines</div>
            <div>npx shopaudit https://example.com --format json</div>
            <div className="pt-2 text-slate-400"># Save a formatted PDF report</div>
            <div>npx shopaudit https://example.com --output report.pdf</div>
          </div>
        </section>

        {/* Security & Cost Guarantees */}
        <section id="security" className="mt-12 grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="flex items-center gap-2 text-base font-bold">
              <Shield className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              Security & Crawling Safeguards
            </h3>
            <ul className="mt-3 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              <li>SSRF protection blocks localhost, private IPv4/IPv6 ranges, cloud metadata IPs, and unsafe redirects after DNS lookup.</li>
              <li>Playwright subresource interception applies the same private-network blocklist to browser requests.</li>
              <li>Respects <code className="font-mono">robots.txt</code>, enforces per-request timeouts, response byte caps, and bounded page/concurrency limits.</li>
              <li>Reads public storefront pages only — never modifies stores, bypasses logins, or collects customer data.</li>
            </ul>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="flex items-center gap-2 text-base font-bold">
              <Code2 className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
              Zero Mandatory Paid APIs or Accounts
            </h3>
            <ul className="mt-3 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              <li>Core auditing is 100% free and MIT-licensed with no mandatory database, user accounts, AI keys, or Shopify Admin credentials.</li>
              <li>Optional Google PageSpeed Insights integration degrades gracefully to local Playwright timings or explicit <code className="font-mono">unknown</code> states.</li>
              <li>Audit history stays in your local browser storage and can be exported as PDF, JSON, or CSV anytime.</li>
            </ul>
          </div>
        </section>
      </main>

      <footer className="mt-16 border-t border-slate-200 py-8 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
        ShopAudit · Free & Open Source under the MIT License · Built for merchants and Shopify developers.
      </footer>
    </div>
  );
}

function FeatureCard({
  icon,
  title,
  items,
}: {
  icon: React.ReactNode;
  title: string;
  items: string[];
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800">
        {icon}
      </div>
      <h3 className="mt-3 text-sm font-bold text-slate-900 dark:text-slate-100">{title}</h3>
      <ul className="mt-2.5 space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
        {items.map((item) => (
          <li key={item}>• {item}</li>
        ))}
      </ul>
    </div>
  );
}
