import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";
import { fileURLToPath, URL } from "node:url";

function run(env) {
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
  const dir = mkdtempSync(join(env.RUNNER_TEMP || tmpdir(), "shopaudit-"));
  const report = join(dir, "report.json");
  const cli = fileURLToPath(new URL("../packages/cli/dist/index.js", import.meta.url));
  const args = [cli, "--max-pages", maxPages, "--format", "json", "--output", report];
  if (browser === "false") args.push("--no-browser");
  if (failOn) args.push("--fail-on", failOn);
  args.push("--", parsed.href);

  // Keep workflow inputs out of the shell and propagate the CLI's exit status.
  const result = spawnSync(process.execPath, args, { stdio: "inherit" });
  if (result.error) throw result.error;
  if (existsSync(report) && env.GITHUB_OUTPUT) {
    appendFileSync(env.GITHUB_OUTPUT, `report-path=${report}\n`, "utf8");
  }
  return result.status ?? 2;
}

try {
  process.exitCode = run(process.env);
} catch (error) {
  process.stderr.write(`ShopAudit: ${error.message}\n`);
  process.exitCode = 2;
}
