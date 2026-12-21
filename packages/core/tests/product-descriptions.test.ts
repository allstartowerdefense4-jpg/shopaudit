import { describe, expect, it } from "vitest";
import { ALL_AUDIT_RULES, parseHtmlPage, runRule, type AuditContext } from "@shopaudit/core";

const rule = ALL_AUDIT_RULES.find((r) => r.id === "shopify-product-description-quality")!;
const substantial =
  "This lightweight casting kit includes two separate powders, a mixing bucket, and illustrated instructions. The maker can hold hands with a partner in the mold and later display the finished sculpture on a desk or shelf. Use the included guide to check setup and drying time.";
const other = substantial.replace("lightweight casting kit", "basic molding set");
const short = "Includes a mixing bucket and illustrated instructions.";
const block = (copy: string) => '<div class="product__description">' + copy + "</div>";
function sample(path: string, body: string, opts: { schema?: boolean; status?: number } = {}) {
  const url = "https://store.example" + path;
  const json = opts.schema
    ? '<script type="application/ld+json">' +
      JSON.stringify({ "@type": "Product", description: substantial }) +
      "</script>"
    : "";
  const html =
    "<!doctype html><html><head>" + json + "</head><body><main>" + body + "</main></body></html>";
  return parseHtmlPage({
    url,
    finalUrl: url,
    status: opts.status ?? 200,
    headers: { "content-type": "text/html" },
    body: html,
    byteLength: Buffer.byteLength(html),
    durationMs: 10,
    redirected: false,
  });
}
function check(...pages: ReturnType<typeof sample>[]) {
  return rule.evaluate({ pages } as AuditContext);
}

describe("Shopify product description evidence", () => {
  it("does not count JSON-LD-only copy as storefront text", async () => {
    const page = sample("/products/cast", "", { schema: true });
    expect(page.productDescriptionWordCount).toBeNull();
    expect(await check(page)).toMatchObject({ status: "unknown", manualReviewRequired: true });
  });
  it("does not infer a thin description from an unidentified or hidden block", async () => {
    const page = sample(
      "/products/cast",
      "<div hidden>" + block(short) + "</div><div id='hydrate'></div>",
    );
    expect(await check(page)).toMatchObject({ status: "unknown", manualReviewRequired: true });
  });
  it("counts measured initial HTML rather than borrowing richer JSON-LD", async () => {
    expect(await check(sample("/products/cast", block(short), { schema: true }))).toMatchObject({
      status: "fail",
      checkedCount: 1,
      failedCount: 1,
      manualReviewRequired: true,
      evidence: [{ detail: expect.stringContaining("thin") }],
    });
  });
  it("counts variants, collection aliases and tracking as one product", async () => {
    const pages = [
      "/products/cast?variant=123",
      "/products/cast?utm_source=ig",
      "/collections/gifts/products/cast/",
    ].map((path) => sample(path, block(substantial)));
    expect(await check(...pages)).toMatchObject({
      status: "pass",
      checkedCount: 1,
      passedCount: 1,
      failedCount: 0,
      evidence: [],
    });
  });
  it("still flags duplicated copy across distinct same-locale products", async () => {
    expect(
      await check(
        sample("/fr/products/cast", block(substantial)),
        sample("/fr/products/mold", block(substantial)),
        sample("/fr/collections/gifts/products/cast", block(substantial)),
      ),
    ).toMatchObject({
      status: "fail",
      checkedCount: 2,
      failedCount: 2,
      evidence: [
        { detail: expect.stringContaining("2 distinct products") },
        { detail: expect.stringContaining("2 distinct products") },
      ],
    });
  });
  it("compares markets separately", async () => {
    expect(
      await check(
        sample("/fr/products/cast", block(substantial)),
        sample("/en/products/cast", block(substantial)),
      ),
    ).toMatchObject({ status: "pass", checkedCount: 2 });
  });
  it("treats contradictory measurements across one product's variants as unknown", async () => {
    expect(
      await check(
        sample("/products/cast?variant=123", block(substantial)),
        sample("/products/cast?variant=124", block(other)),
      ),
    ).toMatchObject({ status: "unknown", manualReviewRequired: true });
  });
  it("keeps confirmed findings when another product could not be measured", async () => {
    expect(
      await check(
        sample("/products/cast", block(short)),
        sample("/products/mold", "", { schema: true }),
      ),
    ).toMatchObject({
      status: "fail",
      checkedCount: 1,
      failedCount: 1,
      summary: expect.stringContaining("manual review"),
    });
  });
  it("does not award a clean pass when a second product was not measured", async () => {
    expect(
      await check(
        sample("/products/cast", block(substantial)),
        sample("/products/mold", block(short), { status: 404 }),
      ),
    ).toMatchObject({ status: "unknown", checkedCount: 1, passedCount: 1, failedCount: 0 });
  });
  it("does not give partial unknown coverage a scored pass", async () => {
    const pages = [
      sample("/products/cast", block(substantial)),
      sample("/products/mold", "", { schema: true }),
    ];
    const report = await runRule({ pages } as AuditContext, rule);
    expect(report).toMatchObject({ status: "unknown", checkedCount: 1, passedCount: 1 });
    expect(report.passRatio).toBeUndefined();
  });
  it("counts one failed product when copy is both thin and duplicated", async () => {
    expect(
      await check(sample("/products/cast", block(short)), sample("/products/mold", block(short))),
    ).toMatchObject({
      status: "fail",
      checkedCount: 2,
      failedCount: 2,
      evidence: [{}, {}, {}, {}],
    });
  });
});
