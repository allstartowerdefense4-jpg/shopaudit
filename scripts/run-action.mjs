import { spawnSync } from "node:child_process";
import {
  appendFileSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  statSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import process from "node:process";
import { fileURLToPath, URL } from "node:url";

function baselineFile(env) {
  const input = env.SHOPAUDIT_BASELINE?.trim();
  if (!input) return;
  if (!env.GITHUB_WORKSPACE || isAbsolute(input) || !input.toLowerCase().endsWith(".json"))
    throw new Error("Set baseline to a relative JSON file inside the workspace.");
  try {
    const root = realpathSync(env.GITHUB_WORKSPACE);
    const file = realpathSync(resolve(root, input));
    const local = relative(root, file);
    if (
      local === ".." ||
      local.startsWith(".." + sep) ||
      isAbsolute(local) ||
      !statSync(file).isFile()
    )
      throw new Error();
    return file;
  } catch {
    throw new Error("Baseline must be a readable JSON file within the workspace.");
  }
}

// Keep storefront and baseline strings out of workflow markup.
function summary(report, gated) {
  const { score, crawl, comparison } = report;
  const { fail, pass, unknown, not_applicable: na = 0 } = score.countsByStatus;
  const number = (value) => (Number.isFinite(value) ? String(value) : "N/A");
  const lines = [
    "## ShopAudit",
    "",
    gated ? "**Severity threshold reached.**" : "Audit completed.",
    "",
    `Score: ${score.overall === null ? "Not measured" : number(score.overall) + "/100"} | Coverage: ${number(score.coveragePercent)}% | Pages: ${number(crawl.pagesCrawled)}`,
    "",
    `Passed: ${number(pass)} | Failed: ${number(fail)} | Unknown: ${number(unknown)} | Not applicable: ${number(na)}`,
  ];
  if (comparison) {
    lines.push(
      "",
      `Score change: ${number(comparison.overallDelta)} | Newly failing: ${number(comparison.newlyFailed.length)} | Rules now passing in the sample: ${number(comparison.newlyPassed.length)}`,
    );
    if (comparison.newlyPassed.length)
      lines.push(
        "",
        "Repairs on previously affected pages are not verified. See the JSON report for pages to recheck.",
      );
    if (comparison.warnings?.length)
      lines.push(
        "",
        "Comparison notes are available. Read the warnings in the report before interpreting changes.",
      );
  }
  return lines.join("\n") + "\n";
}

export function run(env, launch = spawnSync) {
  const url = env.SHOPAUDIT_URL?.trim() ?? "";
  const maxPages = env.SHOPAUDIT_MAX_PAGES || "5";
  const failOn = env.SHOPAUDIT_FAIL_ON?.trim().toLowerCase() ?? "";
  const browser = env.SHOPAUDIT_BROWSER || "false";
  const parsed = URL.canParse(url) ? new URL(url) : undefined;
  if (!/^https?:\/\//i.test(url) || !parsed || parsed.username || parsed.password) {
    throw new Error("Set url to a public HTTP(S) storefront URL without credentials.");
  }
  if (!/^(?:[1-9]|[12][0-9]|30)$/.test(maxPages)) {
    throw new Error("Set max-pages to an integer from 1 to 30.");
  }
  if (failOn && !["critical", "high", "medium", "low"].includes(failOn)) {
    throw new Error("Set fail-on to critical, high, medium, low, or leave it empty.");
  }
  if (browser !== "true" && browser !== "false") {
    throw new Error("Set browser to true or false.");
  }
  const baseline = baselineFile(env);
  const dir = mkdtempSync(join(env.RUNNER_TEMP || tmpdir(), "shopaudit-"));
  const report = join(dir, "report.json");
  const cli = fileURLToPath(new URL("../packages/cli/dist/index.js", import.meta.url));
  const args = [
    cli,
    "--non-interactive",
    "--max-pages",
    maxPages,
    "--format",
    "json",
    "--output",
    report,
  ];
  if (browser === "false") args.push("--no-browser");
  if (failOn) args.push("--fail-on", failOn);
  if (baseline) args.push("--compare", baseline);
  args.push("--", parsed.href);

  // Keep workflow inputs out of the shell and propagate the CLI's exit status.
  const result = launch(process.execPath, args, { stdio: "ignore" });
  if (result.error) throw result.error;
  if (![0, 1].includes(result.status) || !existsSync(report)) {
    process.stderr.write(
      "ShopAudit: no report generated. Check the public URL, baseline and audit settings.\n",
    );
    return result.status || 3;
  }
  if (env.GITHUB_STEP_SUMMARY)
    appendFileSync(
      env.GITHUB_STEP_SUMMARY,
      summary(JSON.parse(readFileSync(report, "utf8")), result.status === 1),
    );
  if (env.GITHUB_OUTPUT) {
    appendFileSync(env.GITHUB_OUTPUT, `report-path=${report}\n`, "utf8");
  }
  return result.status ?? 2;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = run(process.env);
  } catch (error) {
    process.stderr.write(`ShopAudit: ${error.message}\n`);
    process.exitCode = 2;
  }
}
