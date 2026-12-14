import type { AuditComparison, AuditReport, RuleSeverity } from "@shopaudit/shared";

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

export function formatTerminalReport(
  report: AuditReport,
  comparison?: AuditComparison,
): string {
  const lines: string[] = [];
  lines.push("");
  lines.push(bold(`ShopAudit Report — ${report.finalUrl}`));
  lines.push(
    dim(
      `Pages crawled: ${report.crawl.pagesCrawled} | Shopify: ${report.shopify.isShopify ? `Yes (${report.shopify.confidence})` : "No"} | Coverage: ${report.score.coveragePercent}% | Duration: ${(report.crawl.durationMs / 1000).toFixed(1)}s`,
    ),
  );
  if (report.shopify.themeName) {
    lines.push(dim(`Detected Theme: ${report.shopify.themeName}`));
  }
  lines.push("");
  lines.push(`${bold("Overall Score:")} ${colorScore(report.score.overall)}`);
  lines.push("");

  lines.push(bold("Category Breakdown"));
  for (const cat of Object.values(report.score.categories)) {
    const line = `  • ${cat.label.padEnd(26)} ${colorScore(cat.score)}  ${dim(`(${cat.passedRules} passed, ${cat.failedRules} failed, ${cat.unknownRules} unknown)`)}`;
    lines.push(line);
  }

  if (comparison) {
    lines.push("");
    lines.push(bold(`Comparison vs Baseline (${comparison.baselineDate})`));
    const deltaStr =
      comparison.overallDelta === null
        ? "N/A"
        : comparison.overallDelta >= 0
          ? green(`+${comparison.overallDelta}`)
          : red(`${comparison.overallDelta}`);
    lines.push(`  Overall Score Delta: ${deltaStr}`);
    lines.push(
      `  Newly Passed: ${green(String(comparison.newlyPassed.length))} | Newly Failed: ${red(String(comparison.newlyFailed.length))} | Unchanged Failures: ${comparison.unchangedFailed.length}`,
    );
  }

  const failed = report.rules.filter((r) => r.status === "fail");
  lines.push("");
  lines.push(bold(`Findings (${failed.length} failing, ${report.score.countsByStatus.pass} passing, ${report.score.countsByStatus.unknown} unknown)`));

  if (failed.length === 0) {
    lines.push(`  ${green("No failing rules detected among evaluated checks.")}`);
  } else {
    const order: Record<RuleSeverity, number> = { critical: 0, high: 1, medium: 2, low: 3 };
    const sorted = [...failed].sort((a, b) => order[a.severity] - order[b.severity]);
    for (const rule of sorted) {
      lines.push(`  ${severityTag(rule.severity)} ${bold(rule.name)} ${dim(`(${rule.id})`)}`);
      lines.push(`    ${rule.summary}`);
      lines.push(`    ${dim("Fix:")} ${rule.recommendation}`);
      for (const ev of rule.evidence.slice(0, 2)) {
        lines.push(`    ${dim("↳")} ${ev.url} — ${ev.detail}`);
      }
      if (rule.evidence.length > 2) {
        lines.push(dim(`    ↳ ...and ${rule.evidence.length - 2} more`));
      }
    }
  }

  const unknown = report.rules.filter((r) => r.status === "unknown");
  if (unknown.length > 0) {
    lines.push("");
    lines.push(bold(`Unknown / Unmeasured (${unknown.length})`));
    for (const rule of unknown) {
      lines.push(`  ${dim("•")} ${rule.name}: ${dim(rule.unknownReason ?? rule.summary)}`);
    }
  }

  lines.push("");
  return lines.join("\n");
}
