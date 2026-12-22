import { expect, it } from "vitest";
import { ALL_AUDIT_RULES, parseHtmlPage, runRule, type AuditContext } from "@shopaudit/core";

const rule = ALL_AUDIT_RULES.find((candidate) => candidate.id === "shopify-offer-prices")!;
const unit = (price: number, priceCurrency = "CAD", extra = {}) => ({
  "@type": "UnitPriceSpecification",
  price,
  priceCurrency,
  ...extra,
});
const regular = (price: number, priceCurrency = "CAD", extra = {}) =>
  unit(price, priceCurrency, { priceType: "https://schema.org/StrikethroughPrice", ...extra });
const offer = (price: number, ...specs: unknown[]) => ({
  "@type": "Offer",
  price,
  priceCurrency: "CAD",
  priceSpecification: specs,
});
function productPage(offers: unknown, suffix = "") {
  const url = "https://store.example/products/travel-bag" + suffix;
  const body =
    '<script type="application/ld+json">' +
    JSON.stringify({
      "@context": "https://schema.org",
      "@type": "Product",
      name: "Travel Bag",
      offers,
    }) +
    "</script>";
  return parseHtmlPage({
    url,
    finalUrl: url,
    status: 200,
    headers: { "content-type": "text/html" },
    body,
    byteLength: Buffer.byteLength(body),
    durationMs: 20,
    redirected: false,
  });
}
async function evaluate(offers: unknown) {
  return runRule({ pages: [productPage(offers)] } as AuditContext, rule);
}
it("flags inverted strikethrough markup within the same offer and currency", async () => {
  const result = await evaluate(offer(79.99, regular(31)));
  expect(result).toMatchObject({ status: "fail", checkedCount: 1, failedCount: 1 });
  expect(result.evidence[0].detail).toContain("same currency");
});
it("accepts a higher regular price and keeps ordinary offer behavior", async () => {
  expect(await evaluate(offer(39, regular(79)))).toMatchObject({ status: "pass", checkedCount: 1 });
  expect(await evaluate(offer(39))).toMatchObject({ status: "pass" });
  expect(await evaluate(offer(-1))).toMatchObject({ status: "fail" });
});
it("supports active price specified in a unique unit-price spec", async () => {
  const offer = { "@type": "Offer", priceSpecification: [unit(79), regular(31)] };
  expect(await evaluate(offer)).toMatchObject({ status: "fail" });
});
it("does not combine offers for different variants", async () => {
  expect(await evaluate([offer(79, regular(99)), offer(19, regular(29))])).toMatchObject({
    status: "pass",
  });
  expect(
    await evaluate([offer(79), { "@type": "Offer", priceSpecification: regular(29) }]),
  ).toMatchObject({ status: "unknown" });
});
it.each([
  ["different currencies", offer(79, regular(31, "USD"))],
  ["multiple regular prices", offer(79, regular(31), regular(99))],
  ["member tier", offer(79, regular(31, "CAD", { validForMemberTier: "Gold" }))],
  ["quantity basis", offer(79, regular(31, "CAD", { referenceQuantity: { value: 2 } }))],
  ["dated sale", { ...offer(79, regular(31)), validFrom: "2026-12-01" }],
  ["ambiguous active price", offer(79, unit(29), regular(31))],
  ["unresolved price spec", offer(79, regular(31), { "@id": "#reference" })],
  ["missing regular currency", offer(79, { ...regular(31), priceCurrency: undefined })],
])("does not assert inversion for %s", async (_name, data) => {
  expect(await evaluate(data)).toMatchObject({
    status: "unknown",
    checkedCount: 0,
    manualReviewRequired: true,
  });
});

it("excludes ambiguous pages from measured coverage, preserving manual review even with a pass", async () => {
  const first = productPage(offer(39, regular(79)));
  const second = productPage(offer(79, regular(31, "USD")), "-second");
  expect(await runRule({ pages: [first, second] } as AuditContext, rule)).toMatchObject({
    status: "unknown",
    checkedCount: 1,
    passedCount: 1,
    failedCount: 0,
    manualReviewRequired: true,
  });
});
