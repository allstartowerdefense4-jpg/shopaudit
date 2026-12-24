import { stripVTControlCharacters } from "node:util";
import { RECHECK_NOTICE, SAMPLE_LABELS } from "@shopaudit/shared/scoring";
import type { AuditComparison, AuditReport, RuleSeverity } from "@shopaudit/shared";

// Treat storefront text and paths as data rather than terminal control sequences.
export function plain(value: string): string {
  return stripVTControlCharacters(value).replace(/\p{Cc}/gu, " ");
}

export function formatComparison(c: AuditComparison): string {
  const delta = (n: number | null | undefined) =>
    n == null ? "N/A" : n >= 0 ? `+${n}` : String(n);
  const lines = [
    `Comparison vs baseline (${plain(c.baselineDate)})`,
    `  Score delta: ${delta(c.overallDelta)} | Coverage change: ${delta(c.coverageDelta)} percentage points`,
    `  ${Object.entries(c.categoryDeltas)
      .map(([category, value]) => `${category}: ${delta(value)}`)
      .join(" | ")}`,
    `  Newly passed: ${c.newlyPassed.length} | Newly failed: ${c.newlyFailed.length} | Unchanged failures: ${c.unchangedFailed.length}`,
    ...c.newlyPassed.map((r) => `  Rule now passing in the sample: ${plain(r.name)}`),
    ...(c.pageRechecks ?? []).map(
      (p) =>
        `  Recheck ${plain(p.ruleId)}: ${plain(p.url ?? "URL unknown")}. ${SAMPLE_LABELS[p.sample]}.`,
    ),
    ...c.newlyFailed.map((r) => `  New: ${plain(r.name)}`),
    ...(c.newlyPassed.length && !c.warnings?.includes(RECHECK_NOTICE)
      ? [`  Note: ${RECHECK_NOTICE}`]
      : []),
    ...(c.warnings ?? []).map((w) => `  Note: ${plain(w)}`),
  ];
  return lines.join("\n");
}

const USE_COLOR = !process.env.NO_COLOR && process.stdout.isTTY;

function c(code: string, text: string): string {
  return USE_COLOR ? `\x1b[${code}m${text}\x1b[0m` : text;
}

const bold = (t: string) => c("1", t);
const dim = (t: string) => c("2", t);
const green = (t: string) => c("32", t);
const yellow = (t: string) => c("33", t);
const red = (t: string) => c("31", t);
const cyan = (t: string) => c("36", t);

function colorScore(score: number | null): string {
  if (score === null) return dim("N/A");
  const s = `${score}/100`;
  if (score >= 85) return green(bold(s));
  if (score >= 60) return yellow(bold(s));
  return red(bold(s));
}

function severityTag(sev: RuleSeverity): string {
  const label = sev.toUpperCase().padEnd(8);
  switch (sev) {
    case "critical":
      return red(bold(`[${label}]`));
    case "high":
      return red(`[${label}]`);
    case "medium":
      return yellow(`[${label}]`);
    case "low":
      return cyan(`[${label}]`);
  }
}

export function formatTerminalReport(report: AuditReport, comparison?: AuditComparison): string {
  const lines: string[] = [];
  lines.push("");
  lines.push(bold(`ShopAudit Report - ${plain(report.finalUrl)}`));
  lines.push(
    dim(
      `Pages crawled: ${report.crawl.pagesCrawled} | Shopify: ${report.shopify.isShopify ? `Yes (${report.shopify.confidence})` : "No"} | Coverage: ${report.score.coveragePercent}% | Duration: ${(report.crawl.durationMs / 1000).toFixed(1)}s`,
    ),
  );
  if (report.shopify.themeName) {
    lines.push(dim(`Detected Theme: ${plain(report.shopify.themeName)}`));
  }
  lines.push("");
  lines.push(`${bold("Overall Score:")} ${colorScore(report.score.overall)}`);
  lines.push("");

  lines.push(bold("Category Breakdown"));
  for (const cat of Object.values(report.score.categories)) {
    const line = `  - ${cat.label.padEnd(26)} ${colorScore(cat.score)}  ${dim(`(${cat.passedRules} passed, ${cat.failedRules} failed, ${cat.unknownRules} unknown, ${cat.notApplicableRules ?? 0} not applicable)`)}`;
    lines.push(line);
  }

  if (comparison) lines.push("", formatComparison(comparison));

  const failed = report.rules.filter((r) => r.status === "fail");
  lines.push("");
  lines.push(
    bold(
      `Findings (${failed.length} failing, ${report.score.countsByStatus.pass} passing, ${report.score.countsByStatus.unknown} unknown, ${report.score.countsByStatus.not_applicable ?? 0} not applicable)`,
    ),
  );

  if (failed.length === 0) {
    lines.push(`  ${green("No failing rules detected among evaluated checks.")}`);
  } else {
    const order: Record<RuleSeverity, number> = { critical: 0, high: 1, medium: 2, low: 3 };
    const sorted = [...failed].sort((a, b) => order[a.severity] - order[b.severity]);
    for (const rule of sorted) {
      lines.push(`  ${severityTag(rule.severity)} ${bold(rule.name)} ${dim(`(${rule.id})`)}`);
      lines.push(`    ${plain(rule.summary)}`);
      lines.push(`    ${dim("Fix:")} ${rule.recommendation}`);
      for (const ev of rule.evidence.slice(0, 2)) {
        lines.push(`    ${dim("-")} ${plain(ev.url)} - ${plain(ev.detail)}`);
      }
      if (rule.evidence.length > 2) {
        lines.push(dim(`    ...and ${rule.evidence.length - 2} more`));
      }
    }
  }

  const unknown = report.rules.filter((r) => r.status === "unknown");
  if (unknown.length > 0) {
    lines.push("");
    lines.push(bold(`Unknown / Unmeasured (${unknown.length})`));
    for (const rule of unknown) {
      lines.push(`  ${dim("-")} ${rule.name}: ${dim(plain(rule.unknownReason ?? rule.summary))}`);
    }
  }

  lines.push("");
  return lines.join("\n");
}
