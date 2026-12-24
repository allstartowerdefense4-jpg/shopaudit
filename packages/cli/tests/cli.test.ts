import { describe, it, expect, vi, onTestFinished } from "vitest";
import { mkdtemp, writeFile, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { type AuditOptions, type AuditReport } from "@shopaudit/shared";
import { MOCK_REPORT } from "../../core/tests/fixtures/report.js";
import { runCli } from "../src/cli.js";

const url = "https://example.com/";
function harness() {
  const output = { out: "", err: "" };
  const audit = vi.fn(async (_target: string, options: AuditOptions = {}) => {
    options.onProgress?.({ stage: "validating", message: "Checking URL" });
    return structuredClone(MOCK_REPORT);
  });
  const run = (args: string[], signal?: AbortSignal) =>
    runCli(
      args,
      {
        stdout: (t) => {
          output.out += t;
        },
        stderr: (t) => {
          output.err += t;
        },
        signal,
      },
      audit,
    );
  return { run, audit, output };
}

describe("ShopAudit CLI", () => {
  it.each([
    ["--version", /\d+\.\d+\.\d+/],
    ["--help", /--deep/],
  ])("prints %s and exits before auditing", async (flag, expected) => {
    const { run, audit, output } = harness();
    expect(await run([flag])).toBe(0);
    expect(output.out).toMatch(expected);
    expect(audit).not.toHaveBeenCalled();
  });
  it("lists filtered JSON rule metadata offline", async () => {
    const { run, audit, output } = harness();
    expect(await run(["--list-rules", "--format", "json", "--category", "seo"])).toBe(0);
    const rules = JSON.parse(output.out);
    expect(rules.length).toBeGreaterThan(0);
    expect(rules.every((r: { category: string }) => r.category === "seo")).toBe(true);
    expect(audit).not.toHaveBeenCalled();
  });
  it.each(
    [
      [],
      ["--no-robots"],
      ["http://localhost"],
      [url, "--deep"],
      [url, "--standard", "--quick"],
      [url, "--quick", "--max-pages", "6"],
      [url, "--max-pages", "1.5"],
      [url, "--timeout", "-1"],
      [url, "--fail-on", "constructor"],
      [url, "--category", "all"],
      [url, "--format", "pdf"],
      [url, "--format", "unknown"],
    ].map((args) => ({ args })),
  )("rejects invalid argv $args before a request", async ({ args }) => {
    const { run, audit, output } = harness();
    expect(await run(args)).toBe(2);
    expect(output.err).not.toBe("");
    expect(audit).not.toHaveBeenCalled();
  });
  it.each([
    { args: [], pages: 12 },
    { args: ["--quick"], pages: 5 },
    { args: ["--standard"], pages: 25 },
    { args: ["--deep", "--authorized"], pages: 100 },
    { args: ["--deep", "--authorized", "--max-pages", "20"], pages: 20 },
  ])("applies mode budget $pages and keeps stdout valid JSON", async ({ args, pages }) => {
    const { run, audit, output } = harness();
    expect(
      await run(["example.com", ...args, "--format", "json", "--category", "seo", "--no-browser"]),
    ).toBe(0);
    expect(audit).toHaveBeenCalledWith(
      url,
      expect.objectContaining({
        maxPages: pages,
        useBrowser: false,
        categories: ["seo"],
        respectRobotsTxt: true,
      }),
    );
    expect(JSON.parse(output.out).id).toBe(MOCK_REPORT.id);
    expect(output.err).toBe("");
  });
  it("prints progress on stderr, not in the table", async () => {
    const { run, output } = harness();
    expect(await run([url])).toBe(0);
    expect(output.err).toContain("[validating]");
    expect(output.out).toContain("Overall Score:");
    expect(output.out).not.toContain("[validating]");
  });
  it("validates config, refuses config-based authorization and allows explicit overrides", async () => {
    const dir = await mkdtemp(join(tmpdir(), "shopaudit-config-"));
    onTestFinished(() => rm(dir, { recursive: true, force: true }));
    const file = join(dir, "settings.json");
    const { run, audit, output } = harness();
    await writeFile(file, '{"authorized":true,"mode":"deep"}');
    expect(await run([url, "--config", file])).toBe(2);
    expect(audit).not.toHaveBeenCalled();
    await writeFile(
      file,
      '{"mode":"quick","timeout":4500,"browser":false,"format":"csv","nonInteractive":true}',
    );
    output.err = "";
    expect(await run([url, "--config", file, "--format", "md"])).toBe(0);
    expect(output.err).toBe("");
    expect(output.out).toMatch(/^# ShopAudit/);
    expect(audit).toHaveBeenCalledWith(
      url,
      expect.objectContaining({ mode: "quick", requestTimeoutMs: 4500, useBrowser: false }),
    );
  });
  it("validates baselines first and saves a comparable report before returning 1 for a gate", async () => {
    const dir = await mkdtemp(join(tmpdir(), "shopaudit-compare-"));
    onTestFinished(() => rm(dir, { recursive: true, force: true }));
    const file = join(dir, "before.json"),
      dest = join(dir, "after.json");
    const { run, audit } = harness();
    const args = [url, "--compare", file, "--output", dest, "--fail-on", "critical"];
    await writeFile(file, "{}");
    expect(await run(args)).toBe(2);
    expect(audit).not.toHaveBeenCalled();
    const old: AuditReport = structuredClone(MOCK_REPORT);
    old.rules[0].status = "pass";
    old.score.overall = 100;
    await writeFile(file, JSON.stringify(old));
    expect(await run(args)).toBe(1);
    const result = JSON.parse(await readFile(dest, "utf8"));
    expect(result.comparison.newlyFailed[0].id).toBe(MOCK_REPORT.rules[0].id);
    expect(result.comparison.overallDelta).toBe(-100);
    expect(JSON.parse(await readFile(file, "utf8"))).toEqual(old);
  });
  it("ignores unknown checks and failures below the severity threshold", async () => {
    const { run, audit } = harness();
    const report = structuredClone(MOCK_REPORT);
    report.rules.push({ ...report.rules[0], id: "unknown", status: "unknown" });
    report.rules[0].severity = "medium";
    audit.mockResolvedValueOnce(report);
    expect(await run([url, "--fail-on", "high"])).toBe(0);
  });
  it.each([
    ["pdf", "%PDF-"],
    ["html", "<!doctype html>"],
    ["md", "# ShopAudit"],
    ["csv", '"Rule ID"'],
  ])("infers a %s file and suppresses CI chatter", async (ext, prefix) => {
    const dir = await mkdtemp(join(tmpdir(), "shopaudit-format-"));
    onTestFinished(() => rm(dir, { recursive: true, force: true }));
    const file = join(dir, "audit." + ext);
    const { run, output } = harness();
    expect(await run([url, "--non-interactive", "--output", file])).toBe(0);
    expect((await readFile(file, "utf8")).startsWith(prefix)).toBe(true);
    expect(output).toEqual({ out: "", err: "" });
  });
  it("returns 130 on cancellation and 3 on runtime errors without leaking the key", async () => {
    const { run, audit, output } = harness();
    expect(await run([url], AbortSignal.abort())).toBe(130);
    expect(audit).not.toHaveBeenCalled();
    audit.mockRejectedValueOnce(new Error("cannot use private-key"));
    expect(await run([url, "--psi-key", "private-key"])).toBe(3);
    expect(output.err).not.toContain("private-key");
  });
});

it("explains a fail-to-pass baseline in the terminal without claiming a repair", async () => {
  const dir = await mkdtemp(join(tmpdir(), "shopaudit-recheck-"));
  onTestFinished(() => rm(dir, { recursive: true, force: true }));
  const before = join(dir, "base.json"),
    old = structuredClone(MOCK_REPORT);
  await writeFile(before, JSON.stringify(old));
  const current = structuredClone(old);
  current.rules[0] = {
    ...current.rules[0],
    status: "pass",
    affectedUrls: [],
    failedCount: 0,
    passedCount: 1,
    summary: "Now passing",
  };
  const { run, audit, output } = harness();
  audit.mockResolvedValueOnce(current);
  expect(await run([url, "--compare", before])).toBe(0);
  expect(output.out).toContain("Rule now passing in the sample");
  expect(output.out).toContain("Repairs on previously affected pages are not verified");
  expect(output.out).toContain(old.rules[0].affectedUrls[0]);
  expect(output.out).not.toContain("Resolved:");
});
