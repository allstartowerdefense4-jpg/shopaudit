import type { AuditReport, RuleResult, RuleSeverity } from "@shopaudit/shared";

// Plain text only. Each renderer owns escaping for its output context.
export interface Line {
  text: string;
  url?: string;
  heading?: boolean;
  check?: boolean;
}

export interface Section {
  title: string;
  lines: Line[];
}

const priority: Record<RuleSeverity, number> = { critical: 0, high: 1, medium: 2, low: 3 };
const scoreLabel = (n: number | null) => (n === null ? "Not measured" : `${n}/100`);
const metric = (n?: number, unit = " ms") => (n === undefined ? "Not measured" : `${n}${unit}`);

export function webLink(value: string): string | undefined {
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return;
    return url.href;
  } catch {
    return;
  }
}

function finding(rule: RuleResult): Line[] {
  const seen = new Set(rule.evidence.map((e) => e.url));
  return [
    { heading: true, text: `${rule.severity.toUpperCase()} | ${rule.name}` },
    {
      text: [rule.id, rule.category, rule.difficulty, rule.assessment].filter(Boolean).join(" / "),
    },
    { text: rule.summary },
    { text: `Why it matters: ${rule.whyItMatters}` },
    ...rule.evidence.map((e) => ({
      text: `Evidence: ${e.detail}${e.selector ? ` (${e.selector})` : ""}`,
      url: e.url,
    })),
    ...rule.affectedUrls
      .filter((url) => !seen.has(url))
      .map((url) => ({ text: "Affected page:", url })),
    { text: `Fix: ${rule.recommendation}` },
    ...rule.fixSteps.map((step, i) => ({ text: `Step ${i + 1}: ${step}` })),
    ...(rule.shopifyFixSteps ?? []).map((step, i) => ({ text: `Shopify ${i + 1}: ${step}` })),
    ...(rule.manualReviewNote ? [{ text: `Verify manually: ${rule.manualReviewNote}` }] : []),
    ...(rule.docsUrl ? [{ text: "Reference:", url: rule.docsUrl }] : []),
  ];
}

/** The same measurements, priorities and caveats drive HTML, Markdown and PDF. */
export function reportSections(report: AuditReport): Section[] {
  const { crawl, score, shopify, coreWebVitals: vitals, rules } = report;
  const failed = rules
    .filter((r) => r.status === "fail")
    .sort((a, b) => priority[a.severity] - priority[b.severity]);
  const unmeasured = rules.filter((r) => r.status === "unknown" || r.status === "not_applicable");
  const passed = rules.filter((r) => r.status === "pass");
  const next = failed[0];
  const sections: Section[] = [
    {
      title: "Executive summary",
      lines: [
        { text: "Storefront:", url: report.finalUrl },
        {
          text: `Audited ${report.createdAt} | Shopify: ${shopify.isShopify ? "detected" : "not detected"} (${shopify.confidence} confidence)${shopify.themeName ? ` | Theme: ${shopify.themeName}` : ""}`,
        },
        {
          heading: true,
          text: `Overall score: ${scoreLabel(score.overall)} | Coverage: ${score.coveragePercent}%`,
        },
        {
          text: `${failed.length} failing, ${passed.length} passing, ${rules.filter((r) => r.status === "unknown").length} unknown, ${rules.filter((r) => r.status === "not_applicable").length} not applicable.`,
        },
        {
          text: next
            ? `Start with ${next.name}: ${next.recommendation}`
            : "No failures among measured checks. Review coverage and manual checks before drawing conclusions.",
        },
      ],
    },
    {
      title: "Category breakdown",
      lines: Object.values(score.categories).map((c) => ({
        text: `${c.label}: ${scoreLabel(c.score)} | ${c.passedRules} passed, ${c.failedRules} failed, ${c.unknownRules} unknown, ${c.notApplicableRules ?? 0} not applicable | weight ${Math.round(c.weight * 100)}%`,
      })),
    },
    {
      title: "Crawl summary",
      lines: [
        {
          text: `${crawl.pagesCrawled} pages crawled (limit ${crawl.pageLimit}) in ${(crawl.durationMs / 1000).toFixed(1)}s. ${crawl.blockedOrSkippedUrls.length} blocked or skipped URLs.`,
        },
        {
          text: `Robots.txt: ${!crawl.robotsTxtFound ? "not found" : crawl.robotsTxtAllowsCrawl ? "root allowed" : "root disallowed"} | Sitemap: ${crawl.sitemapFound ? `${crawl.sitemapUrlsCount} URLs` : "not found"} | Browser: ${crawl.playwrightUsed ? "used" : "not used"}`,
        },
        ...report.pages.map((p) => ({
          text: `${p.pageType} | HTTP ${p.statusCode}:`,
          url: p.finalUrl,
        })),
      ],
    },
    {
      title: "Performance observations",
      lines: [
        { text: `Lab source: ${vitals.source}. Missing measurements do not imply zero.` },
        {
          text: `LCP: ${metric(vitals.lcpMs)} | CLS: ${metric(vitals.cls, "")} | INP: ${metric(vitals.inpMs)}`,
        },
        {
          text: `FCP: ${metric(vitals.fcpMs)} | TTFB: ${metric(vitals.ttfbMs)} | Speed Index: ${metric(vitals.speedIndexMs)}`,
        },
        ...(vitals.performanceScore !== undefined
          ? [{ text: `Lighthouse performance score: ${vitals.performanceScore}/100` }]
          : []),
        {
          text: vitals.field
            ? `Real-user data (CrUX, ${vitals.field.scope}): LCP: ${metric(vitals.field.lcpMs)} | CLS: ${metric(vitals.field.cls, "")} | INP: ${metric(vitals.field.inpMs)}`
            : "Real-user field data: Not measured",
        },
        ...(report.resourceTotals ?? []).map((t) => ({
          text: `Browser transfers: ${t.measuredRequests}/${t.observedRequests} requests measured | bytes: ${t.measuredTransferBytes ?? "Not measured"} | third-party bytes: ${t.thirdPartyMeasuredBytes ?? "Not measured"}`,
          url: t.pageUrl,
        })),
        ...(vitals.note ? [{ text: vitals.note }] : []),
      ],
    },
    {
      title: `Prioritized issues (${failed.length})`,
      lines: failed.length ? failed.flatMap(finding) : [{ text: "No recorded failures." }],
    },
    {
      title: "Accessibility and manual review",
      lines: [
        ...rules
          .filter((r) => r.category === "accessibility")
          .map((r) => ({ text: `${r.name}: ${r.status}` })),
        ...report.manualChecks.flatMap((m) => [
          { heading: true, text: `${m.title}${m.wcagRef ? ` (${m.wcagRef})` : ""}` },
          { text: m.reason },
          { text: m.howToVerify },
        ]),
      ],
    },
    {
      title: "Unknown and not applicable",
      lines: unmeasured.map((r) => ({
        text: `${r.name} (${r.status.replace("_", " ")}): ${r.unknownReason ?? r.summary}`,
      })),
    },
    { title: "Passing checks", lines: passed.map((r) => ({ text: `${r.name}: ${r.summary}` })) },
    { title: "Limitations", lines: report.limitations.map((text) => ({ text })) },
    {
      title: `Methodology ${score.methodologyVersion}`,
      lines: [{ text: score.formulaDescription }],
    },
    {
      title: "Action checklist",
      lines: [
        ...failed.map((r) => ({ check: true, text: `${r.name}: ${r.recommendation}` })),
        ...report.manualChecks.map((m) => ({ check: true, text: m.title })),
        {
          check: true,
          text: "Repeat the audit with the same scope after changes and compare results.",
        },
      ],
    },
  ];
  return sections.filter((s) => s.lines.length > 0);
}
