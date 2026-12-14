import { writeFile } from "node:fs/promises";
import path from "node:path";
import { stripVTControlCharacters } from "node:util";
import { createRequire } from "node:module";
import { Command, CommanderError } from "commander";
import {
  ALL_AUDIT_RULES,
  exportReportToCsv,
  exportReportToHtml,
  exportReportToJson,
  exportReportToMarkdown,
  exportReportToPdf,
  runStoreAudit,
} from "@shopaudit/core";
import { compareReports, normalizeTargetUrl, SEVERITY_WEIGHTS } from "@shopaudit/shared";
import { formatTerminalReport, formatComparison, plain } from "./formatter.js";
import { loadBaseline, resolveOptions, UsageError, type Flags } from "./options.js";

interface Output {
  stdout: (value: string) => void;
  stderr: (value: string) => void;
  signal?: AbortSignal;
}

function command(io: Output) {
  const { version } = createRequire(import.meta.url)("../package.json") as { version: string };
  return new Command()
    .name("shopaudit")
    .description("Audit a public Shopify storefront. Respect robots.txt and site restrictions.")
    .version(version)
    .argument("[url]", "Public HTTP(S) storefront to audit")
    .option("--quick", "Audit up to 5 pages")
    .option("--standard", "Audit up to 25 pages")
    .option("--deep", "Audit up to 100 pages (requires --authorized)")
    .option("--authorized", "Confirm you have permission to perform this deep audit")
    .option(
      "-m, --max-pages <number>",
      "Page budget within the selected mode (default: 12, max: 30 without mode)",
    )
    .option("-t, --timeout <ms>", "Per-request timeout, 1-120000 ms (default: 12000)")
    .option("--no-browser", "Skip Playwright and axe-core browser checks")
    .option("--psi-key <key>", "Google PageSpeed Insights key (prefer SHOPAUDIT_PSI_KEY)")
    .option("--category <name>", "Limit rule results to seo, performance, shopify or accessibility")
    .option("--list-rules", "List rules without crawling (table or JSON)")
    .option("-f, --format <type>", "Report format: table, json, csv, pdf, md or html")
    .option("-o, --output <file>", "Write to a file, inferring format unless --format is set")
    .option("--compare <json>", "Compare with an earlier ShopAudit JSON report")
    .option("--fail-on <severity>", "Exit 1 for failures at or above critical, high, medium or low")
    .option("--config <file>", "Read defaults from an explicit JSON config file")
    .option("--non-interactive", "Suppress progress, color and save notices for CI")
    .configureOutput({ writeOut: io.stdout, writeErr: io.stderr })
    .showHelpAfterError()
    .exitOverride();
}

export async function runCli(
  argv: string[],
  io: Output,
  audit: typeof runStoreAudit = runStoreAudit,
): Promise<number> {
  let apiKey: string | undefined;
  try {
    const program = command(io).parse(argv, { from: "user" });
    const flags = program.opts<Flags>();
    const options = await resolveOptions(flags);
    const { format, category, nonInteractive } = options;
    const save = async (value: string | Buffer) => {
      if (flags.output) {
        const file = path.resolve(flags.output);
        await writeFile(file, value);
        if (!nonInteractive) io.stderr(`Saved ${format.toUpperCase()} report to ${plain(file)}\n`);
      } else if (typeof value === "string") {
        io.stdout(value.endsWith("\n") ? value : value + "\n");
      }
    };

    if (flags.listRules) {
      const rules = ALL_AUDIT_RULES.filter((r) => !category || r.category === category).map(
        ({ id, name, category, severity, assessment, description, docsUrl }) => ({
          id,
          name,
          category,
          severity,
          assessment,
          description,
          docsUrl,
        }),
      );
      await save(
        format === "json"
          ? JSON.stringify(rules, null, 2)
          : rules
              .map(
                (r) =>
                  `${r.category.padEnd(14)} ${r.severity.padEnd(9)} ${r.id.padEnd(36)} ${r.name}`,
              )
              .join("\n"),
      );
      return 0;
    }

    const [target] = program.args;
    if (!target)
      throw new UsageError("A storefront URL is required. Try shopaudit --help or --list-rules.");
    let url: string;
    try {
      url = normalizeTargetUrl(target).href;
    } catch {
      throw new UsageError(
        "Use a public HTTP(S) storefront URL without credentials, private hosts or custom ports.",
      );
    }
    const baseline = flags.compare ? await loadBaseline(flags.compare) : undefined;
    const progress = !nonInteractive && format === "table" && !flags.output;
    apiKey = flags.psiKey ?? process.env.SHOPAUDIT_PSI_KEY;
    io.signal?.throwIfAborted();
    const report = await audit(url, {
      mode: options.mode,
      authorized: !!flags.authorized,
      maxPages: options.maxPages,
      categories: category ? [category] : undefined,
      requestTimeoutMs: options.timeout,
      useBrowser: options.browser,
      respectRobotsTxt: true,
      pageSpeedApiKey: apiKey,
      signal: io.signal,
      onProgress: progress ? (ev) => io.stderr(`[${ev.stage}] ${plain(ev.message)}\n`) : undefined,
    });
    io.signal?.throwIfAborted();
    const comparison = baseline ? compareReports(baseline, report) : undefined;
    if (comparison && !["json", "table"].includes(format)) {
      io.stderr(stripVTControlCharacters(formatComparison(comparison)) + "\n");
    }
    switch (format) {
      case "json": {
        const result = comparison ? { ...report, comparison } : report;
        await save(exportReportToJson(result));
        break;
      }
      case "csv":
        await save(exportReportToCsv(report));
        break;
      case "pdf":
        await save(await exportReportToPdf(report));
        break;
      case "md":
        await save(exportReportToMarkdown(report));
        break;
      case "html":
        await save(exportReportToHtml(report));
        break;
      case "table": {
        const text = formatTerminalReport(report, comparison);
        await save(nonInteractive || flags.output ? stripVTControlCharacters(text) : text);
      }
    }
    if (options.failOn) {
      const threshold = SEVERITY_WEIGHTS[options.failOn];
      if (
        report.rules.some((r) => r.status === "fail" && SEVERITY_WEIGHTS[r.severity] >= threshold)
      )
        return 1;
    }
    return 0;
  } catch (error) {
    if (error instanceof CommanderError) return error.exitCode === 0 ? 0 : 2;
    if (io.signal?.aborted) {
      io.stderr("ShopAudit: audit cancelled.\n");
      return 130;
    }
    const message = plain(error instanceof Error ? error.message : "Audit failed.");
    io.stderr(`ShopAudit: ${apiKey ? message.replaceAll(apiKey, "[redacted]") : message}\n`);
    return error instanceof UsageError ? 2 : 3;
  }
}
