import { beforeEach, describe, expect, it, vi } from "vitest";
import { runStoreAudit } from "../src/auditor.js";
import { crawlStorefront } from "../src/crawl/crawler.js";
import { ALL_AUDIT_RULES } from "../src/rules/index.js";
import { safeFetch, type SafeFetchResponse } from "../src/network/ssrf.js";

vi.mock("../src/network/ssrf.js", async (loadOriginal) => ({
  ...(await loadOriginal<typeof import("../src/network/ssrf.js")>()),
  safeFetch: vi.fn(),
}));

const base = "https://example.com";
function response(
  url: string,
  body: string,
  status = 200,
  contentType = "text/html",
): SafeFetchResponse {
  return {
    url,
    finalUrl: url,
    status,
    headers: { "content-type": contentType, "x-shopid": "fixture" },
    body,
    byteLength: Buffer.byteLength(body),
    durationMs: 12,
    redirected: false,
  };
}
function html(title: string, content: string) {
  return `<!doctype html><html lang="en"><head><title>${title}</title><meta name="description" content="A local fixture for testing storefront audit integration and reports."></head><body><main><h1>${title}</h1>${content}</main></body></html>`;
}

describe("controlled storefront integrations", () => {
  beforeEach(() => vi.resetAllMocks());

  it("builds a transparent report with representative pages, progress, and inventory", async () => {
    const events: string[] = [];
    vi.mocked(safeFetch).mockImplementation(async (url) => {
      const path = new URL(url).pathname;
      if (path === "/robots.txt")
        return response(url, "User-agent: *\nDisallow: /outside\n", 200, "text/plain");
      if (path === "/sitemap.xml")
        return response(
          url,
          `<urlset><url><loc>${base}/products/fixture</loc></url></urlset>`,
          200,
          "application/xml",
        );
      if (path === "/")
        return response(
          url,
          html(
            "Storefront fixture home",
            '<a href="/products/fixture">Fixture</a><a href="/gone">Broken</a><a href="/outside">Excluded</a>',
          ),
        );
      if (path === "/products/fixture")
        return response(
          url,
          html(
            "Storefront fixture product",
            '<div class="product__description">A short local product fixture.</div>',
          ),
        );
      return response(url, "", 404);
    });

    const report = await runStoreAudit(base, {
      useBrowser: false,
      mode: "quick",
      maxPages: 2,
      categories: ["seo"],
      pageSpeedApiKey: "",
      customRules: [
        {
          ...ALL_AUDIT_RULES[0]!,
          id: "fixture-custom-seo",
          evaluate: () => ({ status: "pass", summary: "A real fixture assertion" }),
        },
      ],
      onProgress: (event) => events.push(event.stage),
    });
    expect(report.crawl).toMatchObject({ pagesCrawled: 2, pageLimit: 2, playwrightUsed: false });
    expect(report.rules.every((rule) => rule.category === "seo")).toBe(true);
    expect(report.rules.find((rule) => rule.id === "fixture-custom-seo")?.status).toBe("pass");
    expect(report.inventory?.products).toEqual([
      expect.objectContaining({ url: base + "/products/fixture", descriptionWords: 5 }),
    ]);
    expect(report.inventory?.brokenLinks).toEqual([
      expect.objectContaining({ url: base + "/gone", status: 404 }),
    ]);
    expect(events).toContain("sitemap");
    expect(events).toContain("reporting");
    expect(events.at(-1)).toBe("complete");
    expect(vi.mocked(safeFetch).mock.calls.some(([url]) => url.endsWith("/outside"))).toBe(false);
  });

  it("retains linked GET failures without probing them again or inventing links for guessed URLs", async () => {
    const refund = "/fr/policies/refund-policy";
    const footer =
      '<a href="' +
      refund +
      '?utm_medium=test#section">Retours</a>' +
      '<a href="' +
      refund +
      '">Refund</a>' +
      '<a href="/policies/privacy-policy">Privacy</a>' +
      '<a href="/policies/terms-of-service">Terms</a>';
    vi.mocked(safeFetch).mockImplementation(async (url) => {
      const path = new URL(url).pathname;
      if (path === "/") return response(url, html("Local storefront", footer));
      if (path === refund) return response(url, "Gone", 410, "text/plain");
      if (path === "/policies/terms-of-service" || path === "/policies/privacy-policy")
        return response(url, html("Local policy", "Policy text"));
      return response(url, "", 404);
    });
    const report = await runStoreAudit(base, {
      useBrowser: false,
      pageSpeedApiKey: "",
      categories: ["shopify"],
      maxPages: 6,
    });
    const result = report.rules.find((r) => r.id === "shopify-policy-links")!;
    expect(result).toMatchObject({
      status: "fail",
      checkedCount: 4,
      passedCount: 2,
      failedCount: 2,
    });
    expect(result.evidence).toContainEqual({
      url: base + refund,
      detail: expect.stringContaining("HTTP 410"),
    });
    expect(report.inventory?.brokenLinks).toEqual([
      { url: base + refund, sourceUrl: base + "/", status: 410 },
    ]);
    const calls = vi
      .mocked(safeFetch)
      .mock.calls.filter(([url]) => new URL(url).pathname === refund);
    expect(calls).toHaveLength(1);
    expect(calls[0][1]?.method ?? "GET").toBe("GET");
  });

  it("reports a dead shipping link without calling its unverified alternative broken", async () => {
    const stale = "/policies/shipping-policy";
    const alternate = "/pages/delivery";
    const healthy = [
      "/policies/privacy-policy",
      "/policies/refund-policy",
      "/policies/terms-of-service",
    ];
    const footer = [...healthy, stale, alternate]
      .map(
        (path) =>
          '<a href="' + path + '">' + (path === alternate ? "Shipping Policy" : "Read") + "</a>",
      )
      .join("");
    vi.mocked(safeFetch).mockImplementation(async (url) => {
      const path = new URL(url).pathname;
      if (path === "/") return response(url, html("Example shop", footer));
      if (healthy.includes(path)) return response(url, html("Sample policy", "Policy text"));
      if (path === alternate) return response(url, "Unavailable", 503, "text/plain");
      return response(url, "", 404);
    });
    const report = await runStoreAudit(base, {
      useBrowser: false,
      pageSpeedApiKey: "",
      categories: ["shopify"],
      maxPages: 6,
    });
    const result = report.rules.find((r) => r.id === "shopify-policy-links")!;
    expect(result).toMatchObject({
      status: "unknown",
      passedCount: 3,
      failedCount: 0,
      checkedCount: 3,
      manualReviewRequired: true,
    });
    expect(result.evidence).toContainEqual({
      url: base + alternate,
      detail: expect.stringContaining("not verified"),
    });
    expect(report.inventory?.brokenLinks).toContainEqual({
      url: base + stale,
      sourceUrl: base + "/",
      status: 404,
    });
  });
  it.each([
    { maxPages: 1, method: "HEAD" },
    { maxPages: 5, method: "GET" },
  ])(
    "does not verify a shipping policy redirected to the homepage via $method",
    async ({ maxPages, method }) => {
      const shipping = "/policies/shipping-policy";
      const paths = [
        shipping,
        "/policies/privacy-policy",
        "/policies/refund-policy",
        "/policies/terms-of-service",
      ];
      const home = html(
        "Fixture shop",
        paths.map((path) => '<a href="' + path + '">Read</a>').join(""),
      );
      vi.mocked(safeFetch).mockImplementation(async (url) => {
        const path = new URL(url).pathname;
        if (path === "/") return response(url, home);
        if (path === shipping)
          return { ...response(url, home), finalUrl: base + "/", redirected: true };
        if (paths.includes(path)) return response(url, html("Fixture policy", "Policy"));
        return response(url, "", 404);
      });
      const report = await runStoreAudit(base, {
        useBrowser: false,
        pageSpeedApiKey: "",
        categories: ["shopify"],
        maxPages,
      });
      const result = report.rules.find((r) => r.id === "shopify-policy-links")!;
      expect(result).toMatchObject({
        status: "unknown",
        checkedCount: 3,
        passedCount: 3,
        failedCount: 0,
        manualReviewRequired: true,
      });
      expect(result.evidence).toContainEqual({
        url: base + shipping,
        detail: expect.stringMatching(/redirect/i),
      });
      expect(report.inventory?.brokenLinks).toHaveLength(0);
      const requests = vi.mocked(safeFetch).mock.calls.filter(([url]) => url === base + shipping);
      expect(requests).toHaveLength(1);
      expect(requests[0][1]?.method ?? "GET").toBe(method);
    },
  );

  it("checks the exact campaign landing request without submitting a cart form", async () => {
    const landing = base + "/products/fixture?variant=42&utm_source=fixture";
    vi.mocked(safeFetch).mockImplementation(async (url) => {
      if (url === landing)
        return response(
          url,
          html(
            "Campaign fixture",
            '<form action="/cart/add"><input type="hidden" name="id" value="43"></form>',
          ),
        );
      return response(url, "", 404);
    });
    const report = await runStoreAudit(landing, {
      useBrowser: false,
      pageSpeedApiKey: "",
      categories: ["shopify"],
      maxPages: 1,
    });
    expect(report.targetUrl).toBe(landing);
    expect(report.rules.find((r) => r.id === "shopify-variant-id")).toMatchObject({
      status: "fail",
      checkedCount: 1,
      evidence: [
        {
          url: landing,
          detail: expect.stringContaining("Requested variant 42; initial form variant 43"),
        },
      ],
    });
    expect(
      vi.mocked(safeFetch).mock.calls.some(([url]) => new URL(url).pathname.startsWith("/cart")),
    ).toBe(false);
  });

  it("rejects duplicate custom IDs before crawling", async () => {
    await expect(runStoreAudit(base, { customRules: [ALL_AUDIT_RULES[0]!] })).rejects.toThrow(
      /duplicate/,
    );
    expect(safeFetch).not.toHaveBeenCalled();
  });

  it("honors disallow even when an old client passes the deprecated override", async () => {
    vi.mocked(safeFetch).mockImplementation(async (url) =>
      response(url, "User-agent: *\nDisallow: /\n", 200, "text/plain"),
    );
    const crawled = await crawlStorefront(base, { respectRobotsTxt: false });
    expect(crawled.robotsAllowsHome).toBe(false);
    expect(crawled.pages).toEqual([]);
    expect(safeFetch).toHaveBeenCalledTimes(1);
  });

  it("rejects non-HTML landing responses with a useful message", async () => {
    vi.mocked(safeFetch).mockImplementation(async (url) =>
      url.endsWith("robots.txt")
        ? response(url, "", 404)
        : response(url, "{}", 200, "application/json"),
    );
    await expect(crawlStorefront(base)).rejects.toThrow(/did not return accessible HTML/);
  });
});
