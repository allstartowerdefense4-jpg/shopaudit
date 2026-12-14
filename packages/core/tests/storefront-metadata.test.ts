import { describe, expect, it } from "vitest";
import { ALL_AUDIT_RULES, parseHtmlPage, type AuditContext } from "@shopaudit/core";

function page(head: string, body = "", byteLength?: number, status = 200) {
  const url = "https://store.example/";
  const html = `<!doctype html><html><head>${head}</head><body>${body}</body></html>`;
  return parseHtmlPage({
    url,
    finalUrl: url,
    status,
    headers: { "content-type": "text/html" },
    body: html,
    byteLength: byteLength ?? Buffer.byteLength(html),
    durationMs: 20,
    redirected: false,
  });
}

function evaluate(id: string, ...pages: ReturnType<typeof page>[]) {
  const rule = ALL_AUDIT_RULES.find((candidate) => candidate.id === id);
  if (!rule) throw new Error(`Rule was not registered: ${id}`);
  return rule.evaluate({ pages } as AuditContext);
}

describe("Storefront metadata and HTML budget rules", () => {
  it("extracts named and property card tags from document head", async () => {
    const good = page(
      '<meta property="Twitter:Card" content="summary_large_image"><meta name="twitter:title" content="Store"><meta property="og:image" content="https://store.example/hero.jpg">',
    );
    expect(good.twitterCard).toEqual({
      "twitter:card": "summary_large_image",
      "twitter:title": "Store",
    });
    expect(await evaluate("seo-twitter-cards", good)).toMatchObject({
      status: "pass",
      passedCount: 1,
    });
  });

  it("accepts Open Graph fallback and identifies missing large-card images and unsupported card types", async () => {
    const fallback = page(
      '<meta property="og:type" content="website"><meta property="og:title" content="Store"><meta property="og:description" content="Goods">',
    );
    const noImage = page(
      '<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="Store">',
    );
    const badCard = page('<meta name="twitter:card" content="image">');
    expect(await evaluate("seo-twitter-cards", fallback, noImage, badCard)).toMatchObject({
      status: "fail",
      checkedCount: 3,
      passedCount: 1,
      failedCount: 2,
    });
  });

  it("handles shortcut, relative, and image-data favicons without fetching an asset", async () => {
    for (const href of ["/assets/favicon.png", "data:image/png;base64,YQ=="]) {
      expect(
        await evaluate("shopify-favicon", page(`<link href="${href}" rel="SHORTCUT ICON">`)),
      ).toMatchObject({ status: "pass" });
    }
    const invalid = page(
      '<link rel="apple-touch-icon" href="/touch.png"><link rel="icon" href="javascript:void(0)">',
      '<link rel="icon" href="/body.png">',
    );
    expect(await evaluate("shopify-favicon", invalid)).toMatchObject({
      status: "fail",
      checkedCount: 1,
      failedCount: 1,
    });
  });

  it("accepts cross-domain alternates, scripts, x-default and harmless identical duplicates", async () => {
    const good = page(
      [
        '<link hreflang="en-CA" href="https://ca.store.example/" rel="alternate">',
        '<link rel="Alternate" hreflang="EN-ca" href="https://ca.store.example">',
        '<link rel="alternate" hreflang="zh-Hant" href="https://store.example/zh">',
        '<link rel="alternate" hreflang="x-default" href="https://store.example/">',
      ].join(""),
    );
    expect(await evaluate("shopify-hreflang-validation", good, page(""))).toMatchObject({
      status: "pass",
      checkedCount: 1,
    });
  });

  it("reports malformed locales, relative destinations and conflicts once per page", async () => {
    const bad = page(
      [
        '<link rel="alternate" hreflang="en_CA" href="https://store.example/">',
        '<link rel="alternate" hreflang="en-UK" href="https://store.example/">',
        '<link rel="alternate" hreflang="fr" href="/fr">',
        '<link rel="alternate" hreflang="de" href="https://store.example/de">',
        '<link rel="alternate" hreflang="DE" href="https://store.example/another">',
      ].join(""),
    );
    const result = await evaluate("shopify-hreflang-validation", bad);
    expect(result).toMatchObject({ status: "fail", checkedCount: 1, failedCount: 1 });
    expect(result.evidence?.[0]?.detail).toMatch(
      /invalid locale.*absolute HTTP.*conflicting destinations/,
    );
  });

  it("uses measured bytes, includes the budget boundary, and ignores unsuccessful responses", async () => {
    const result = await evaluate(
      "perf-html-payload-size",
      page("", "", 256_000),
      page("", "", 256_001),
      page("", "", 900_000, 404),
    );
    expect(result).toMatchObject({
      status: "fail",
      checkedCount: 2,
      passedCount: 1,
      failedCount: 1,
    });
    expect(result.evidence?.[0]?.detail).toContain("256,001 bytes");
  });

  it("reports unknown when the input needed by a rule is unavailable", async () => {
    for (const id of [
      "seo-twitter-cards",
      "shopify-favicon",
      "shopify-hreflang-validation",
      "perf-html-payload-size",
    ]) {
      expect(await evaluate(id)).toMatchObject({ status: "unknown" });
    }
    expect(
      await evaluate(
        "shopify-hreflang-validation",
        page('<link rel="alternate" type="application/rss+xml" href="/feed">'),
      ),
    ).toMatchObject({ status: "unknown" });
  });
});
