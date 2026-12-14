import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { resolvePageLimit } from "@shopaudit/core";
import {
  CATEGORY_LABELS,
  SEVERITY_WEIGHTS,
  type AuditMode,
  type AuditCategory,
  type AuditReport,
  type RuleSeverity,
} from "@shopaudit/shared";

export class UsageError extends Error {}

const modes = ["quick", "standard", "deep"] as const;
const formats = ["table", "json", "csv", "pdf", "md", "html"] as const;
type Format = (typeof formats)[number];

export interface Flags {
  quick?: boolean;
  standard?: boolean;
  deep?: boolean;
  authorized?: boolean;
  config?: string;
  format?: string;
  output?: string;
  maxPages?: string;
  timeout?: string;
  browser?: boolean;
  psiKey?: string;
  category?: string;
  compare?: string;
  failOn?: string;
  listRules?: boolean;
  nonInteractive?: boolean;
}

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

async function loadJson(file: string, label: string, bytes: number): Promise<unknown> {
  try {
    const info = await stat(file);
    if (!info.isFile() || info.size > bytes)
      throw new UsageError(`${label} must be a regular file of at most ${bytes} bytes.`);
    return JSON.parse((await readFile(file, "utf8")).replace(/^\uFEFF/, ""));
  } catch (error) {
    if (error instanceof UsageError) throw error;
    throw new UsageError(
      `Could not read ${label} as JSON. Check the path, permissions and JSON syntax.`,
    );
  }
}

function percent(n: unknown): boolean {
  return typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 100;
}

// Only comparison fields are read from the baseline. It is never executed,
// rendered as a new report or used as a source of crawl URLs.
export async function loadBaseline(file: string): Promise<AuditReport> {
  const b = await loadJson(file, "--compare baseline", 16 * 1024 * 1024);
  const invalid = new UsageError(
    "Invalid --compare baseline. Supply a previous ShopAudit JSON report.",
  );
  if (
    !record(b) ||
    typeof b.id !== "string" ||
    typeof b.targetUrl !== "string" ||
    typeof b.createdAt !== "string" ||
    !Number.isFinite(Date.parse(b.createdAt)) ||
    !Array.isArray(b.rules) ||
    !b.rules.every(
      (r) =>
        record(r) &&
        typeof r.id === "string" &&
        typeof r.status === "string" &&
        ["pass", "fail", "unknown", "not_applicable"].includes(r.status),
    ) ||
    new Set(b.rules.map((r) => r.id)).size !== b.rules.length ||
    !Array.isArray(b.pages) ||
    !b.pages.every((p) => record(p) && typeof p.finalUrl === "string") ||
    !record(b.coreWebVitals) ||
    typeof b.coreWebVitals.source !== "string" ||
    !record(b.score) ||
    !percent(b.score.coveragePercent) ||
    typeof b.score.methodologyVersion !== "string" ||
    !(b.score.overall === null || percent(b.score.overall)) ||
    !record(b.score.categories)
  )
    throw invalid;
  for (const name of Object.keys(CATEGORY_LABELS)) {
    const category = b.score.categories[name];
    if (!record(category) || !(category.score === null || percent(category.score))) throw invalid;
  }
  return b as unknown as AuditReport;
}

async function config(file: string): Promise<Record<string, unknown>> {
  const data = await loadJson(file, "--config file", 65536);
  if (!record(data)) throw new UsageError("--config expects a JSON object.");
  for (const [key, value] of Object.entries(data)) {
    if (["maxPages", "timeout"].includes(key) && Number.isSafeInteger(value)) continue;
    if (["browser", "nonInteractive"].includes(key) && typeof value === "boolean") continue;
    if (["category", "mode", "format", "failOn"].includes(key) && typeof value === "string")
      continue;
    throw new UsageError(`Unknown or mistyped --config field: ${key}.`);
  }
  return data;
}

function choice<T extends string>(value: unknown, options: readonly T[], name: string): T {
  const selected = options.find((o) => o === String(value).toLowerCase());
  if (selected === undefined)
    throw new UsageError(`${name} must be one of: ${options.join(", ")}.`);
  return selected;
}

function integer(value: unknown, name: string, max: number): number {
  if (!/^[1-9]\d*$/.test(String(value)) || Number(value) > max)
    throw new UsageError(`${name} must be an integer from 1 to ${max}.`);
  return Number(value);
}

export async function resolveOptions(flags: Flags) {
  const cfg = flags.config ? await config(flags.config) : {};
  const requested = modes.filter((m) => flags[m]);
  if (requested.length > 1)
    throw new UsageError("Choose only one of --quick, --standard and --deep.");
  const mode: AuditMode | undefined =
    requested[0] ?? (cfg.mode === undefined ? undefined : choice(cfg.mode, modes, "mode"));
  if (mode === "deep" && !flags.authorized)
    throw new UsageError(
      "Deep audits require --authorized. Only confirm for a store you have permission to audit.",
    );
  const limit = resolvePageLimit({ mode, authorized: flags.authorized, maxPages: 100 });
  const maxPages = integer(
    flags.maxPages ?? cfg.maxPages ?? (mode ? limit : 12),
    "--max-pages",
    limit,
  );
  const timeout = integer(flags.timeout ?? cfg.timeout ?? 12000, "--timeout", 120000);
  const category = flags.category ?? cfg.category;
  const failOn = flags.failOn ?? cfg.failOn;
  const extension = path
    .extname(flags.output ?? "")
    .toLowerCase()
    .slice(1);
  const inferred =
    formats.find((f) => f === extension) ?? (extension === "markdown" ? "md" : undefined);
  const format: Format = choice(
    flags.format ?? inferred ?? cfg.format ?? "table",
    formats,
    "--format",
  );
  if (format === "pdf" && !flags.output)
    throw new UsageError("PDF output requires --output <file.pdf>.");
  if (
    flags.output &&
    [flags.compare, flags.config].some((f) => f && path.resolve(f) === path.resolve(flags.output!))
  ) {
    throw new UsageError("Use an --output path different from the comparison or config file.");
  }
  if (
    flags.listRules &&
    (flags.compare || failOn !== undefined || !["json", "table"].includes(format))
  )
    throw new UsageError("--list-rules supports table or JSON without --compare or --fail-on.");
  return {
    format,
    mode,
    maxPages,
    timeout,
    category:
      category === undefined
        ? undefined
        : choice(category, Object.keys(CATEGORY_LABELS) as AuditCategory[], "--category"),
    failOn:
      failOn === undefined
        ? undefined
        : choice(failOn, Object.keys(SEVERITY_WEIGHTS) as RuleSeverity[], "--fail-on"),
    browser: flags.browser !== false && cfg.browser !== false,
    nonInteractive: Boolean(flags.nonInteractive || cfg.nonInteractive),
  };
}
