"use client";

import { useRef, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  ExternalLink,
  GitBranch,
  History,
  ListChecks,
  Menu,
  ScanSearch,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import { EXAMPLE_SAMPLE_REPORT as sample } from "../lib/sampleReport";
import { ScoreGauge } from "./ScoreGauge";
import { ThemeToggle } from "./ThemeToggle";

const repository = "https://github.com/allstartowerdefense4-jpg/shopaudit";
const links = [
  ["How it works", "#how"],
  ["Checks", "#features"],
  ["FAQ", "#faq"],
];

function Wordmark() {
  return (
    <span className="inline-flex items-center gap-2 text-xl font-bold tracking-[-0.045em]">
      <svg viewBox="0 0 36 36" width="36" height="36" aria-hidden="true">
        <rect width="36" height="36" rx="11" fill="#006854" />
        <path
          d="M13 13v-2a5 5 0 0 1 10 0v2M9.5 13h17l1.5 14H8Z"
          stroke="#c2fbe6"
          strokeWidth="2.1"
          strokeLinejoin="round"
          fill="none"
        />
        <path
          d="m13.8 20 3.1 3.1 5.8-6.2"
          stroke="white"
          strokeWidth="2.4"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      ShopAudit
    </span>
  );
}

function Navigation({ close }: { close?: () => void }) {
  return (
    <>
      {links.map(([label, url]) => (
        <a className="quiet" key={url} href={url} onClick={close}>
          {label}
        </a>
      ))}
      <a
        className="quiet"
        href={repository}
        onClick={close}
        target="_blank"
        rel="noopener noreferrer"
      >
        <GitBranch size={16} aria-hidden />
        GitHub <ArrowUpRight size={14} aria-hidden />
      </a>
    </>
  );
}

export function Header({
  historyCount,
  onHistory,
  onHome,
  historyOpen,
}: {
  historyCount: number;
  onHistory: () => void;
  onHome: () => void;
  historyOpen: boolean;
}) {
  const [menu, setMenu] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  return (
    <header
      className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]"
      onKeyDown={(e) => {
        if (menu && e.key === "Escape") {
          setMenu(false);
          menuButton.current?.focus();
        }
      }}
    >
      <div className="frame flex h-[68px] items-center justify-between gap-1">
        <button
          type="button"
          className="inline-flex rounded-lg"
          aria-label="ShopAudit home"
          onClick={() => {
            setMenu(false);
            onHome();
          }}
        >
          <Wordmark />
        </button>
        <nav aria-label="Primary" className="hidden lg:flex">
          <Navigation />
        </nav>
        <div className="flex items-center gap-1 sm:gap-2">
          <button
            type="button"
            aria-label={`History (${historyCount})`}
            aria-expanded={historyOpen}
            className="btn px-2 sm:px-3"
            onClick={() => {
              setMenu(false);
              onHistory();
            }}
          >
            <History size={17} aria-hidden />
            <span className="hidden sm:inline">History</span>
            {historyCount > 0 && (
              <span className="hidden rounded-md bg-[var(--tint)] px-1.5 text-xs leading-5 accent sm:inline">
                {historyCount}
              </span>
            )}
          </button>
          <ThemeToggle />
          <button
            ref={menuButton}
            type="button"
            aria-label={menu ? "Close navigation" : "Open navigation"}
            aria-expanded={menu}
            aria-controls="mobile-navigation"
            className="quiet px-2 lg:hidden"
            onClick={() => setMenu(!menu)}
          >
            {menu ? <X size={19} aria-hidden /> : <Menu size={19} aria-hidden />}
          </button>
        </div>
      </div>
      <nav
        id="mobile-navigation"
        aria-label="Mobile"
        hidden={!menu}
        className="rule py-2 lg:hidden"
      >
        <div className="frame grid grid-cols-2 sm:flex">
          <Navigation close={() => setMenu(false)} />
        </div>
      </nav>
    </header>
  );
}

export function SamplePreview({ open, disabled }: { open: () => void; disabled: boolean }) {
  const categories = Object.values(sample.score.categories);
  const [selected, setSelected] = useState(
    sample.rules.find((r) => r.status === "fail")?.category ?? categories[0].category,
  );
  const finding =
    sample.rules.find((r) => r.category === selected && r.status === "fail") ??
    sample.rules.find((r) => r.category === selected);
  return (
    <aside aria-label="Illustrative audit preview" className="relative isolate min-w-0">
      <div
        aria-hidden
        className="preview-grid absolute -inset-y-10 inset-x-0 -z-10 sm:-inset-x-6"
      />
      <div className="panel preview-card mx-auto max-w-lg px-4 py-5 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-base font-semibold tracking-tight">Store health</p>
          <p className="rounded-md bg-[var(--tint)] px-2 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider accent">
            Example report
          </p>
        </div>
        <div className="my-5 grid items-center gap-4 min-[440px]:grid-cols-[auto_1fr]">
          <div className="flex justify-center">
            <ScoreGauge score={sample.score.overall} size={118} />
          </div>
          <div className="grid gap-1" aria-label="Choose an example category" role="group">
            {categories.map((c) => (
              <button
                key={c.category}
                type="button"
                aria-pressed={selected === c.category}
                onClick={() => setSelected(c.category)}
                className="group grid min-h-10 items-center gap-1 rounded-lg px-2 py-1 text-left transition hover:bg-[var(--bg-canvas)] aria-pressed:bg-[var(--tint)]"
              >
                <span className="flex items-center justify-between gap-2 text-xs font-semibold">
                  {c.category === "shopify" ? "Shopify" : c.label}
                  <span className="inline-flex items-center gap-1">
                    {c.score ?? "N/A"} <ChevronRight size={12} aria-hidden />
                  </span>
                </span>
                <span
                  aria-hidden
                  className="block h-1.5 overflow-hidden rounded-full bg-[var(--border-subtle)]"
                >
                  <span
                    style={{ width: `${c.score ?? 0}%` }}
                    className={`block h-full rounded-full ${(c.score ?? 0) >= 85 ? "bg-emerald-600 dark:bg-emerald-400" : "bg-amber-500"}`}
                  />
                </span>
              </button>
            ))}
          </div>
        </div>
        <div className="rule pt-4" aria-live="polite">
          {finding && (
            <div className="min-h-24 animate-fade-slide" key={selected}>
              <div className="flex items-center gap-2 text-sm font-semibold">
                {finding.status === "pass" ? (
                  <Check size={16} className="accent shrink-0" aria-hidden />
                ) : (
                  <Search size={16} className="accent shrink-0" aria-hidden />
                )}
                {finding.name}
              </div>
              <p className="mt-1 text-sm leading-relaxed muted">{finding.summary}</p>
            </div>
          )}
        </div>
        <button className="btn w-full" type="button" disabled={disabled} onClick={open}>
          Open example report <ArrowRight size={16} aria-hidden />
        </button>
      </div>
    </aside>
  );
}

const steps = [
  {
    icon: ScanSearch,
    title: "Scan public pages",
    body: "Enter a store you manage. Choose a small sample or widen the crawl to include more products and collections.",
  },
  {
    icon: ListChecks,
    title: "Pick your first fix",
    body: "Start with the highest-priority failures. Open a finding to see affected pages, evidence and next steps.",
  },
  {
    icon: Check,
    title: "Check your changes",
    body: "Run the audit again after updating your store. Compare the results with an earlier report in this browser.",
  },
];

const checks = [
  [
    "Search visibility",
    "Page titles, meta descriptions, canonical URLs, indexing and broken internal links.",
  ],
  [
    "Product pages",
    "Shopify signals, product descriptions, stock information and structured data.",
  ],
  [
    "Performance",
    "Image dimensions, loading behavior, script weight signals and available browser timings.",
  ],
  [
    "Accessibility",
    "Image descriptions, field labels, automated axe checks when available, and manual checks.",
  ],
];

const faq = [
  [
    "Do I need to install a Shopify app?",
    "No. ShopAudit reads public pages. It doesn’t ask for a Shopify login, install code or edit your theme. Only scan stores you’re authorized to check.",
  ],
  [
    "Where does my data go?",
    "The audit server receives the URL and options. If you provide a PageSpeed key, the server uses it to request data from Google. History is saved in this browser when storage is available. PDF export sends your report to this server to generate the file.",
  ],
  [
    "What does the score mean?",
    "The score combines evaluated checks by category and severity. Checks with missing data don’t count as passes. Review coverage next to the score, especially when comparing audits.",
  ],
  [
    "Why are some checks unavailable?",
    "A store may block crawling or lack a relevant page. Browser or PageSpeed measurements may also be unavailable. Review the coverage notes for details.",
  ],
  [
    "Does a passing audit guarantee compliance?",
    "No. Automated checks cover a sample of your pages. Test key flows manually, especially keyboard navigation, cart interactions and checkout.",
  ],
];

export function Guide() {
  return (
    <>
      <section id="how" className="my-14 sm:my-20">
        <p className="eyebrow">
          <ShieldCheck size={16} aria-hidden />
          How it works
        </p>
        <h2 className="mt-3 text-3xl font-semibold">From store URL to a verified fix</h2>
        <ol className="mt-8 grid gap-6 md:grid-cols-3 md:gap-10">
          {steps.map(({ icon: Icon, title, body }, index) => (
            <li className="rule pt-4" key={title}>
              <div className="flex items-center justify-between accent">
                <Icon size={23} aria-hidden />
                <span className="font-mono text-xs">0{index + 1}</span>
              </div>
              <h3 className="mt-4 text-lg font-semibold">{title}</h3>
              <p className="mt-1 text-sm leading-6 muted">{body}</p>
            </li>
          ))}
        </ol>
      </section>
      <section id="features" className="grid gap-7 lg:grid-cols-2 lg:gap-16">
        <div>
          <p className="eyebrow">What we check</p>
          <h2 className="my-3 text-3xl font-semibold">Look beyond the homepage</h2>
          <dl className="mt-6 space-y-4">
            {checks.map(([title, description]) => (
              <div key={title}>
                <dt className="text-sm font-semibold">{title}</dt>
                <dd className="mt-0.5 text-sm leading-6 muted">{description}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div
          id="cli"
          className="flex flex-col justify-center rounded-2xl bg-[#103631] p-7 text-white sm:p-10"
        >
          <Code2 size={30} className="text-emerald-300" aria-hidden />
          <h2 className="mt-5 text-2xl font-semibold">Open source, from crawl to score</h2>
          <p className="mt-3 max-w-md text-sm leading-6 text-emerald-50">
            Inspect each rule on GitHub, run the CLI in your build or self-host the dashboard. The
            same TypeScript engine powers all three.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-4">
            <a
              className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-white px-3 text-sm font-semibold text-emerald-950 hover:bg-emerald-100"
              href={repository}
              target="_blank"
              rel="noopener noreferrer"
            >
              View on GitHub <ExternalLink size={15} aria-hidden />
            </a>
            <span className="font-mono text-xs text-emerald-200">MIT license</span>
          </div>
        </div>
      </section>
      <section id="faq" className="my-16 grid gap-6 lg:grid-cols-[1fr_2fr]">
        <h2 className="text-3xl font-semibold">Frequent questions</h2>
        <div>
          {faq.map(([question, answer]) => (
            <details className="rule group" key={question}>
              <summary className="flex list-none items-center justify-between gap-3 py-4 text-base font-semibold">
                {question}
                <ChevronDown
                  className="shrink-0 transition-transform group-open:rotate-180"
                  size={17}
                  aria-hidden
                />
              </summary>
              <p className="pb-5 text-sm leading-6 muted">{answer}</p>
            </details>
          ))}
        </div>
      </section>
    </>
  );
}

export function Footer() {
  return (
    <footer className="rule">
      <div className="frame flex flex-wrap items-center justify-between gap-4 py-7">
        <Wordmark />
        <p className="text-sm muted">Independent, MIT-licensed storefront auditor.</p>
        <a href="#main-content" className="quiet">
          Back to top ↑
        </a>
      </div>
    </footer>
  );
}
