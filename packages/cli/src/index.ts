#!/usr/bin/env node
import fs from "node:fs/promises";
import path from "node:path";
import { Command } from "commander";
import {
  exportReportToCsv,
  exportReportToJson,
  exportReportToPdf,
  runStoreAudit,
} from "@shopaudit/core";
import { compareReports, type AuditReport, type RuleSeverity } from "@shopaudit/shared";
import { formatTerminalReport } from "./formatter.js";

interface CliOptions {
  format: string;
  output?: string;
  maxPages: string;
  timeout: string;
  browser: boolean;
  psiKey?: string;
  robots: boolean;
  compare?: string;
  failOn?: string;
}

const SEVERITY_RANK: Record<RuleSeverity, number> = {
  critical: 3,
  high: 2,
  medium: 1,
  low: 0,
};

const program = new Command();

program
  .name("shopaudit")
  .description("Free, open-source Shopify storefront auditing tool.")
  .version("0.1.0")
  .argument("<url>", "Public storefront URL to audit (e.g. https://example.com)")
  .option("-f, --format <format>", "Output format: table, json, csv, pdf", "table")
  .option("-o, --output <path>", "Write report to file (infers format from .json/.csv/.pdf)")
  .option("-m, --max-pages <number>", "Maximum storefront pages to crawl (1-30)", "12")
  .option("-t, --timeout <ms>", "Request timeout in milliseconds", "12000")
  .option("--no-browser", "Skip Playwright & axe-core browser checks")
  .option("--psi-key <key>", "Optional Google PageSpeed Insights API key")
  .option("--no-robots", "Ignore robots.txt disallow rules (not recommended)")
  .option("--compare <baselineJson>", "Compare against a previous JSON report file")
  .option("--fail-on <severity>", "Exit with code 1 if any failing rule meets severity (critical|high|medium|low)")
  .action(async (url: string, opts: CliOptions) => {
    try {
      let format = opts.format.toLowerCase();
      if (opts.output) {
        const ext = path.extname(opts.output).toLowerCase();
        if (ext === ".json") format = "json";
        else if (ext === ".csv") format = "csv";
        else if (ext === ".pdf") format = "pdf";
      }

      if (!["table", "json", "csv", "pdf"].includes(format)) {
        console.error(`Unsupported format "${format}". Choose table, json, csv, or pdf.`);
        process.exit(2);
      }

      const showProgress = format === "table" && !opts.output;
      const report = await runStoreAudit(url, {
        maxPages: Number(opts.maxPages) || 12,
        requestTimeoutMs: Number(opts.timeout) || 12_000,
        useBrowser: opts.browser,
        pageSpeedApiKey: opts.psiKey,
        respectRobotsTxt: opts.robots,
        onProgress: showProgress
          ? (ev) => {
              process.stderr.write(`[${ev.stage}] ${ev.message}\n`);
            }
          : undefined,
      });

      let comparison;
      if (opts.compare) {
        const rawBaseline = await fs.readFile(opts.compare, "utf8");
        const baseline = JSON.parse(rawBaseline) as AuditReport;
        comparison = compareReports(baseline, report);
      }

      if (opts.output) {
        const resolved = path.resolve(opts.output);
        if (format === "pdf") {
          const pdfBuf = await exportReportToPdf(report);
          await fs.writeFile(resolved, pdfBuf);
        } else if (format === "csv") {
          await fs.writeFile(resolved, exportReportToCsv(report), "utf8");
        } else if (format === "json") {
          await fs.writeFile(resolved, exportReportToJson(report), "utf8");
        } else {
          await fs.writeFile(resolved, formatTerminalReport(report, comparison), "utf8");
        }
        console.log(`Saved ${format.toUpperCase()} report to ${resolved}`);
      } else {
        if (format === "json") {
          process.stdout.write(exportReportToJson(report) + "\n");
        } else if (format === "csv") {
          process.stdout.write(exportReportToCsv(report) + "\n");
        } else if (format === "pdf") {
          console.error("PDF output requires --output <file.pdf>.");
          process.exit(2);
        } else {
          process.stdout.write(formatTerminalReport(report, comparison));
        }
      }

      if (opts.failOn) {
        const threshold = opts.failOn.toLowerCase() as RuleSeverity;
        if (!(threshold in SEVERITY_RANK)) {
          console.error(`Invalid --fail-on severity "${opts.failOn}".`);
          process.exit(2);
        }
        const minRank = SEVERITY_RANK[threshold];
        const triggered = report.rules.some(
          (r) => r.status === "fail" && SEVERITY_RANK[r.severity] >= minRank,
        );
        if (triggered) process.exit(1);
      }
    } catch (err) {
      console.error(`ShopAudit Error: ${err instanceof Error ? err.message : String(err)}`);
      process.exit(1);
    }
  });

program.parse();
