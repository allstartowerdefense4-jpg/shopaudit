import type { AuditContext, ParsedPage } from "../crawl/types.js";
import { htmlPages } from "./storefrontMetadata.js";
import { schema } from "./structuredData.js";
import type { RuleEvaluation } from "./types.js";

type Entity = Record<string, unknown>;
const list = (v: unknown): unknown[] => (v == null ? [] : Array.isArray(v) ? v : [v]);
const entity = (v: unknown): v is Entity =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const selector = 'script[type="application/ld+json"]';

function inspect(
  page: ParsedPage,
): { status: "pass" | "fail" | "unknown"; detail?: string } | undefined {
  const { products, groups, nodes } = schema(page);
  const offers = [...products, ...groups].flatMap((p) => list(p.offers));
  if (!offers.length) {
    if (page.signals?.invalidJsonLd)
      return {
        status: "unknown",
        detail: "Malformed JSON-LD prevents verifying whether product offer markup is present.",
      };
    return;
  }

  // Only resolve exact, unambiguous IDs already present in this page's structured data.
  // Never fetch a referenced offer/price specification, or borrow a neighboring offer's currency.
  const ids = new Map<string, Entity | null>();
  for (const n of nodes) {
    if (typeof n["@id"] === "string" && Object.keys(n).some((k) => k !== "@id")) {
      const id = n["@id"];
      if (!ids.has(id)) ids.set(id, n);
      else if (ids.get(id) !== n) ids.set(id, null);
    }
  }
  const resolve = (v: unknown) => {
    if (typeof v === "string") return ids.get(v);
    if (!entity(v)) return undefined;
    if (typeof v["@id"] === "string" && Object.keys(v).every((k) => k === "@id"))
      return ids.get(v["@id"]);
    return v;
  };

  const codes = new Set<string>();
  let uncertain = false;
  for (const ref of offers) {
    const offer = resolve(ref);
    if (!offer) {
      uncertain = true;
      continue;
    }
    const specs = list(offer.priceSpecification).map(resolve);
    const incomplete = specs.some((s) => !s);
    const currencies = [offer.priceCurrency, ...specs.map((s) => s?.priceCurrency)].filter(
      (c) => c !== undefined,
    );
    if (!currencies.length && !incomplete)
      return {
        status: "fail",
        detail: "A sampled offer has no priceCurrency in its offer or price specification.",
      };
    for (const c of currencies) {
      if (typeof c !== "string" || !/^[A-Z]{3}$/.test(c))
        return {
          status: "fail",
          detail: "A sampled priceCurrency is not a three-letter uppercase code.",
        };
      codes.add(c);
    }
    uncertain ||= incomplete;
  }
  if (uncertain)
    return {
      status: "unknown",
      detail: "An offer or price specification could not be resolved in the sampled JSON-LD.",
    };
  if (codes.size > 1)
    return {
      status: "unknown",
      detail:
        "Multiple currency codes are declared; verify which offer applies to the intended market.",
    };
  return { status: "pass" };
}

export function evaluateOfferCurrencies(ctx: AuditContext): RuleEvaluation {
  const pages = htmlPages(ctx.pages);
  const measured = pages
    .filter((p) => p.pageType === "product")
    .flatMap((p) => {
      const result = inspect(p);
      return result ? [{ url: p.finalUrl, ...result }] : [];
    });
  const count = (s: string) => measured.filter((r) => r.status === s).length;
  const passed = count("pass"),
    failed = count("fail"),
    unknown = count("unknown");
  const evidence = measured.flatMap((r) =>
    r.detail ? [{ url: r.url, selector, detail: r.detail }] : [],
  );
  const counts = { passedCount: passed, failedCount: failed, checkedCount: passed + failed };
  if (!measured.length)
    return pages.length
      ? {
          status: "not_applicable",
          summary: "No product offers were identified in the sampled JSON-LD.",
        }
      : {
          status: "unknown",
          summary: "No successful HTML pages were sampled.",
          unknownReason: "No successful HTML pages were sampled.",
        };
  const summary = `${passed} product page(s) with a consistent code, ${failed} with missing or malformed codes, ${unknown} requiring manual review. Storefront and checkout currency were not tested.`;
  return {
    ...counts,
    status: failed ? "fail" : unknown ? "unknown" : "pass",
    summary,
    unknownReason:
      !failed && unknown
        ? "The sampled offers do not establish a single currency for each evaluated product page."
        : undefined,
    manualReviewRequired: unknown > 0 || failed > 0,
    evidence,
  };
}
