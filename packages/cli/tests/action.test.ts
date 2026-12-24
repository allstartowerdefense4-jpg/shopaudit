import { mkdtempSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { describe, expect, it, vi, onTestFinished } from "vitest";
import { compareReports } from "@shopaudit/shared";
import { run } from "../../../scripts/run-action.mjs";
import { MOCK_REPORT } from "../../core/tests/fixtures/report.js";

function fixture() {
  const dir = mkdtempSync(join(tmpdir(), "shopaudit-action-"));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  const workspace = join(dir, "checkout");
  mkdirSync(workspace);
  return {
    SHOPAUDIT_URL: "https://example.com/",
    RUNNER_TEMP: dir,
    GITHUB_WORKSPACE: workspace,
    GITHUB_STEP_SUMMARY: join(dir, "summary.md"),
    GITHUB_OUTPUT: join(dir, "outputs"),
    SHOPAUDIT_BASELINE: "baseline.json",
    SHOPAUDIT_FAIL_ON: "critical",
  };
}

describe("GitHub Action wrapper", () => {
  it("reports threshold failures, retains the artifact path and outputs only safe numeric summaries", () => {
    const env = fixture();
    const baseline = join(env.GITHUB_WORKSPACE, env.SHOPAUDIT_BASELINE);
    writeFileSync(baseline, JSON.stringify(MOCK_REPORT));
    const result = run(env, (_node: string, args: string[]) => {
      expect(args[args.indexOf("--compare") + 1]).toBe(realpathSync(baseline));
      expect(args[args.indexOf("--fail-on") + 1]).toBe("critical");
      expect(args.slice(-2)).toEqual(["--", env.SHOPAUDIT_URL]);
      expect(args).toContain("--non-interactive");
      expect(args).toContain("--no-browser");
      const comparison = {
        ...compareReports(MOCK_REPORT, MOCK_REPORT),
        newlyPassed: [MOCK_REPORT.rules[0]],
        warnings: ["do not render untrusted content"],
      };
      writeFileSync(
        args[args.indexOf("--output") + 1],
        JSON.stringify({ ...MOCK_REPORT, comparison }),
      );
      return { status: 1 };
    });
    expect(result).toBe(1);
    const summary = readFileSync(env.GITHUB_STEP_SUMMARY, "utf8");
    expect(summary).toContain("Severity threshold reached");
    expect(summary).toContain("Score change: 0");
    expect(summary).toContain("Comparison notes are available");
    expect(summary).toContain("Rules now passing in the sample: 1");
    expect(summary).toContain("Repairs on previously affected pages are not verified");
    expect(summary).not.toMatch(/resolved/i);
    expect(summary).not.toContain("untrusted content");
    expect(summary).not.toContain(MOCK_REPORT.finalUrl);
    expect(readFileSync(env.GITHUB_OUTPUT, "utf8")).toMatch(/^report-path=.+report\.json\n$/);
  });

  it("does not accept baselines outside the workspace or invalid workflow inputs", () => {
    const env = fixture();
    writeFileSync(join(env.RUNNER_TEMP, "outside.json"), "{}");
    const launch = vi.fn();
    for (const overrides of [
      { SHOPAUDIT_BASELINE: "../outside.json" },
      { SHOPAUDIT_BASELINE: "missing.json" },
      { SHOPAUDIT_BASELINE: "", SHOPAUDIT_FAIL_ON: "invalid" },
      { SHOPAUDIT_BASELINE: "", SHOPAUDIT_URL: "https://user:pass@example.org" },
      { SHOPAUDIT_BASELINE: "", SHOPAUDIT_MAX_PAGES: "0" },
      { SHOPAUDIT_BASELINE: "", SHOPAUDIT_BROWSER: "yes" },
    ])
      expect(() => run({ ...env, ...overrides }, launch)).toThrow();
    expect(launch).not.toHaveBeenCalled();
  });
});
