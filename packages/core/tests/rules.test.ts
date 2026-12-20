import { describe, expect, it } from "vitest";
import {
  ALL_AUDIT_RULES,
  detectShopify,
  parseHtmlPage,
  parseRobotsTxt,
  runAllRules,
  type AuditContext,
} from "@shopaudit/core";

function buildContext(overrides: Partial<AuditContext> = {}): AuditContext {
  const homeHtml = `<!doctype html>
  <html lang="en">
  <head>
    <title>Acme Storefront — Quality Goods</title>
    <meta name="description" content="Shop handcrafted everyday carry goods, backpacks, and travel accessories shipped worldwide." />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <link rel="canonical" href="https://acme-goods.com/" />
    <meta property="og:title" content="Acme Storefront" />
    <meta property="og:description" content="Handcrafted everyday carry goods." />
    <meta property="og:image" content="https://cdn.shopify.com/hero.webp" />
    <meta property="og:type" content="website" />
  </head>
  <body>
    <main>
      <h1>Everyday Carry Goods</h1>
      <img src="https://cdn.shopify.com/hero.webp" srcset="https://cdn.shopify.com/hero-800.webp 800w" width="1200" height="600" alt="Hero bag" />
      <img src="https://cdn.shopify.com/card1.webp" srcset="https://cdn.shopify.com/card1-600.webp 600w" width="600" height="600" loading="lazy" alt="Card 1" />
      <img src="https://cdn.shopify.com/card2.webp" srcset="https://cdn.shopify.com/card2-600.webp 600w" width="600" height="600" loading="lazy" alt="Card 2" />
    </main>
    <footer>
      <a href="/policies/privacy-policy">Privacy</a>
      <a href="/policies/refund-policy">Refund</a>
      <a href="/policies/terms-of-service">Terms</a>
      <a href="/policies/shipping-policy">Shipping</a>
    </footer>
    <script>var Shopify = { theme: { name: "Dawn" } };</script>
  </body>
  </html>`;

  const homePage = parseHtmlPage({
    url: "https://acme-goods.com/",
    finalUrl: "https://acme-goods.com/",
    status: 200,
    headers: { "x-shopid": "12345", "content-type": "text/html" },
    body: homeHtml,
    byteLength: Buffer.byteLength(homeHtml),
    durationMs: 110,
    redirected: false,
  });

  const robots = parseRobotsTxt(
    "User-agent: *\nDisallow: /admin\nSitemap: https://acme-goods.com/sitemap.xml",
    true,
  );

  const base: AuditContext = {
    targetUrl: "https://acme-goods.com/",
    finalUrl: "https://acme-goods.com/",
    origin: "https://acme-goods.com",
    shopify: detectShopify(homePage, robots.rawText),
    robots,
    sitemap: {
      found: true,
      sitemapUrl: "https://acme-goods.com/sitemap.xml",
      urls: ["https://acme-goods.com/"],
      errors: [],
    },
    pages: [homePage],
    internalLinkChecks: [
      ...homePage.links.map((link) => ({
        url: link.resolvedUrl,
        finalUrl: link.resolvedUrl,
        sourcePageUrl: homePage.finalUrl,
        status: 200,
      })),
      {
        url: "https://acme-goods.com/pages/about",
        sourcePageUrl: "https://acme-goods.com/",
        status: 200,
      },
    ],
    imageAssetChecks: [
      {
        url: "https://cdn.shopify.com/hero.webp",
        pageUrl: "https://acme-goods.com/",
        contentType: "image/webp",
        byteLength: 95_000,
        status: 200,
      },
    ],
    playwright: { used: false, skippedReason: "Disabled in unit test", metrics: [] },
    coreWebVitals: { source: "unavailable", note: "Disabled in unit test" },
    crawlSummary: {
      startUrl: "https://acme-goods.com/",
      normalizedOrigin: "https://acme-goods.com",
      startedAt: "2026-12-14T00:00:00Z",
      completedAt: "2026-12-14T00:00:01Z",
      durationMs: 1000,
      pagesCrawled: 1,
      pageLimit: 10,
      robotsTxtFound: true,
      robotsTxtAllowsCrawl: true,
      sitemapFound: true,
      sitemapUrlsCount: 1,
      playwrightUsed: false,
      blockedOrSkippedUrls: [],
    },
    ...overrides,
  };

  return base;
}

describe("Audit rule suite", () => {
  it("contains at least 20 distinct modular audit rules", () => {
    expect(ALL_AUDIT_RULES.length).toBeGreaterThanOrEqual(20);
    const ids = new Set(ALL_AUDIT_RULES.map((r) => r.id));
    expect(ids.size).toBe(ALL_AUDIT_RULES.length);
  });

  it("returns pass for healthy pages and unknown for unmeasured browser rules", async () => {
    const results = await runAllRules(buildContext());
    const byId = new Map(results.map((r) => [r.id, r]));

    expect(byId.get("seo-page-title")?.status).toBe("pass");
    expect(byId.get("seo-canonical-url")?.status).toBe("pass");
    expect(byId.get("seo-broken-internal-links")?.status).toBe("pass");
    expect(byId.get("perf-image-optimization")?.status).toBe("pass");
    expect(byId.get("shopify-policy-links")?.status).toBe("pass");
    expect(byId.get("a11y-image-alt-text")?.status).toBe("pass");

    // Browser rules honestly report unknown when Playwright did not run
    expect(byId.get("perf-core-web-vitals")?.status).toBe("unknown");
    expect(byId.get("a11y-axe-automated")?.status).toBe("unknown");
    expect(byId.get("a11y-keyboard-focus")?.status).toBe("unknown");
  });

  it("flags broken links, missing alt text, missing canonical, and render-blocking scripts", async () => {
    const badHtml = `<!doctype html>
    <html>
    <head>
      <title>Hi</title>
      <meta name="robots" content="noindex" />
      <script src="https://thirdparty.example.com/widget.js"></script>
    </head>
    <body>
      <h3>Skipped heading</h3>
      <img src="/big.jpg" />
      <form><input type="text" name="email" /></form>
    </body>
    </html>`;

    const badPage = parseHtmlPage({
      url: "https://bad-store.com/",
      finalUrl: "https://bad-store.com/",
      status: 200,
      headers: {},
      body: badHtml,
      byteLength: Buffer.byteLength(badHtml),
      durationMs: 90,
      redirected: false,
    });

    const ctx = buildContext({
      targetUrl: "https://bad-store.com/",
      finalUrl: "https://bad-store.com/",
      origin: "https://bad-store.com",
      pages: [badPage],
      internalLinkChecks: [
        {
          url: "https://bad-store.com/missing",
          sourcePageUrl: "https://bad-store.com/",
          status: 404,
        },
      ],
      imageAssetChecks: [
        {
          url: "https://bad-store.com/big.jpg",
          pageUrl: "https://bad-store.com/",
          contentType: "image/jpeg",
          byteLength: 550_000,
          status: 200,
        },
      ],
    });

    const results = await runAllRules(ctx);
    const byId = new Map(results.map((r) => [r.id, r]));

    expect(byId.get("seo-page-title")?.status).toBe("fail");
    expect(byId.get("seo-meta-description")?.status).toBe("fail");
    expect(byId.get("seo-heading-hierarchy")?.status).toBe("fail");
    expect(byId.get("seo-canonical-url")?.status).toBe("fail");
    expect(byId.get("seo-indexability")?.status).toBe("fail");
    expect(byId.get("seo-broken-internal-links")?.status).toBe("fail");
    expect(byId.get("perf-image-optimization")?.status).toBe("fail");
    expect(byId.get("perf-render-blocking")?.status).toBe("fail");
    expect(byId.get("a11y-image-alt-text")?.status).toBe("fail");
    expect(byId.get("a11y-form-labels")?.status).toBe("fail");
    expect(byId.get("a11y-document-landmarks")?.status).toBe("fail");
  });
});
