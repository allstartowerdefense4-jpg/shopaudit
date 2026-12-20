import { expect, it, describe } from "vitest";
import { calculateScoreBreakdown } from "@shopaudit/shared";
import {
  parseHtmlPage,
  runAllRules,
  parseRobotsTxt,
  ALL_AUDIT_RULES,
  type AuditContext,
} from "@shopaudit/core";

function parse(body: string, path = "/", headers: Record<string, string> = {}) {
  const url = "https://shop.example" + path;
  return parseHtmlPage({
    url,
    finalUrl: url,
    status: 200,
    body,
    headers,
    byteLength: Buffer.byteLength(body),
    durationMs: 1,
    redirected: false,
  });
}
type Page = ReturnType<typeof parse>;
function sample(pages: Page[], overrides: Partial<AuditContext> = {}): AuditContext {
  const origin = "https://shop.example";
  return {
    origin,
    targetUrl: origin + "/",
    finalUrl: origin + "/",
    pages,
    shopify: { isShopify: true, confidence: "high", signals: ["fixture"] },
    robots: parseRobotsTxt(
      "User-agent: *\nAllow: /\nSitemap: https://shop.example/sitemap.xml",
      true,
    ),
    sitemap: {
      found: true,
      sitemapUrl: origin + "/sitemap.xml",
      urls: pages.map((p) => p.finalUrl),
      errors: [],
    },
    internalLinkChecks: [],
    imageAssetChecks: [],
    playwright: { used: false, metrics: [] },
    coreWebVitals: { source: "unavailable" },
    crawlSummary: {
      startUrl: origin + "/",
      normalizedOrigin: origin,
      startedAt: "",
      completedAt: "",
      durationMs: 1,
      pagesCrawled: pages.length,
      pageLimit: 10,
      robotsTxtFound: true,
      robotsTxtAllowsCrawl: true,
      sitemapFound: true,
      sitemapUrlsCount: pages.length,
      playwrightUsed: false,
      blockedOrSkippedUrls: [],
    },
    ...overrides,
  };
}
type Cases = [string, string, string, string?][];
function testCases(cases: Cases) {
  it.each(cases)(
    "%s checks both outcomes and records page evidence",
    async (id, good, bad, path = "/") => {
      const rule = ALL_AUDIT_RULES.find((r) => r.id === id)!;
      const page = parse(bad, path);
      expect(await rule.evaluate(sample([parse(good, path)]))).toMatchObject({
        status: "pass",
        passedCount: 1,
        checkedCount: 1,
      });
      expect(await rule.evaluate(sample([page]))).toMatchObject({
        status: "fail",
        failedCount: 1,
        checkedCount: 1,
        evidence: [{ url: page.finalUrl, detail: expect.any(String) }],
      });
      expect((await rule.evaluate(sample([]))).status).toBe("unknown");
    },
  );
}
describe("Source DOM semantics", () => {
  testCases([
    ["a11y-link-names", '<a href="/cart"><img alt="Bag"></a>', '<a href="/cart"><svg></svg></a>'],
    [
      "a11y-button-names",
      '<button aria-labelledby="add"></button><span id="add">Add</span>',
      '<button aria-labelledby="gone"></button>',
    ],
    ["a11y-duplicate-ids", '<p id="a"></p><p id="b"></p>', '<p id="x"></p><p id="x"></p>'],
    [
      "a11y-aria-references",
      '<button aria-controls="drawer">Cart</button><div id="drawer"></div>',
      '<div aria-describedby="one two" id="one"></div>',
    ],
    [
      "a11y-aria-states",
      '<button aria-pressed="mixed">All</button>',
      '<button aria-expanded="yes">Menu</button>',
    ],
    ["a11y-frame-titles", '<iframe title="Location"></iframe>', "<iframe></iframe>"],
    [
      "a11y-table-headers",
      "<table><tr><th>Size</th><td>Large</td></tr></table>",
      "<table><tr><td>Large</td></tr></table>",
    ],
    ["a11y-document-language", '<html lang="fr-CA">', '<html lang="en_US">'],
    [
      "a11y-viewport-zoom",
      '<meta name="viewport" content="maximum-scale=2">',
      '<meta name="viewport" content="user-scalable = no">',
    ],
    ["a11y-document-landmarks", "<main>Content</main>", "<p>Content</p>"],
  ]);
  it("excludes hidden buttons, empty samples and unmeasured input without scoring them", async () => {
    const page = parse("<div hidden><button></button></div>");
    const rule = (await runAllRules(sample([page]))).find((r) => r.id === "a11y-button-names");
    expect(rule?.status).toBe("not_applicable");
    expect(rule?.passRatio).toBeUndefined();
    expect(rule?.assessment).toBe("heuristic");
    const input = parse('<label for="q"></label><input id="q" aria-labelledby="absent">');
    const labels = ALL_AUDIT_RULES.find((r) => r.id === "a11y-form-labels")!;
    expect((await labels.evaluate(sample([input]))).status).toBe("fail");
  });
});

function ld(data: unknown) {
  return `<script type="application/ld+json">${JSON.stringify(data)}</script>`;
}
const canonical = (path: string) => `<link rel="canonical" href="https://shop.example${path}">`;
const alternate = (path: string) =>
  `<link rel="alternate" hreflang="fr" href="https://shop.example${path}">`;
const robots = (value: string) => `<meta name="robots" content="${value}">`;
describe("Search discovery", () => {
  testCases([
    [
      "seo-conflicting-metadata",
      "<title>Title</title>",
      "<title>Title</title><title>Another</title>",
    ],
    ["seo-multiple-h1", "<h1>First</h1>", "<h1>First</h1><h1>Second</h1>"],
    [
      "seo-canonical-conflicts",
      canonical("/") + canonical("/"),
      canonical("/") + canonical("/copy"),
    ],
    ["seo-robots-conflicts", robots("noindex, follow"), robots("index") + robots("noindex")],
    ["seo-sitemap-consistency", canonical("/"), robots("none")],
    [
      "seo-social-image-url",
      '<meta property="og:image" content="https://cdn.example/image.jpg">',
      '<meta property="og:image" content="/relative.jpg">',
    ],
    [
      "seo-fragment-targets",
      '<a href="#size">Sizing</a><div id="size"></div>',
      '<a href="#gone">Missing</a>',
    ],
    [
      "seo-json-ld-syntax",
      ld({ "@type": "Product" }),
      '<script type="application/ld+json">{bad}</script>',
    ],
    [
      "seo-breadcrumb-schema",
      ld({
        "@type": "BreadcrumbList",
        itemListElement: [
          { position: 1, name: "Goods" },
          { position: 2, name: "Tote" },
        ],
      }),
      ld({ "@type": "BreadcrumbList", itemListElement: [{ position: 2 }] }),
      "/products/tote",
    ],
    [
      "seo-organization-schema",
      ld({ "@graph": [{ "@type": "OnlineStore", name: "Store", url: "https://shop.example" }] }),
      ld({ "@type": "Organization", name: "Store" }),
    ],
  ]);
  it("checks page links, reciprocal language destinations, preferred pages and digests across a sample", async () => {
    const body = `<main>${"long text ".repeat(22)}</main>`;
    const paired = (ok: boolean) => [
      parse(alternate("/fr") + `<a href="/products/${ok ? "hat" : "bag"}">Product</a>` + body),
      parse((ok ? alternate("/") : robots("noindex")) + "<p>Language</p>", "/fr"),
      parse(canonical("/fr"), "/alias"),
      parse(`<main>${"long text ".repeat(ok ? 25 : 22)}</main>`, "/products/hat"),
    ];
    for (const ok of [true, false]) {
      const results = await runAllRules(sample(paired(ok)));
      for (const id of [
        "seo-incoming-links",
        "seo-hreflang-return",
        "seo-canonical-destination",
        "seo-main-content-duplicates",
      ]) {
        expect(results.find((r) => r.id === id)?.status, id).toBe(ok ? "pass" : "fail");
      }
    }
  });
  it("distinguishes unmeasured and non-applicable from failed checks", async () => {
    const results = await runAllRules(
      sample([parse(canonical("/not-crawled") + alternate("/fr"))], {
        internalLinkChecks: [
          {
            url: "https://shop.example/gone",
            status: null,
            sourcePageUrl: "https://shop.example/",
            error: "timeout",
          },
        ],
      }),
    );
    for (const id of [
      "seo-hreflang-return",
      "seo-canonical-destination",
      "seo-broken-internal-links",
    ]) {
      expect(results.find((r) => r.id === id)?.status, id).toBe("unknown");
    }
    expect(results.find((r) => r.id === "seo-json-ld-syntax")?.status).toBe("not_applicable");
  });
  it("checks URL paths without scanning query parameters", async () => {
    const rule = ALL_AUDIT_RULES.find((r) => r.id === "seo-page-path")!;
    expect((await rule.evaluate(sample([parse("OK", "/new-items?utm_source=a_b")]))).status).toBe(
      "pass",
    );
    expect((await rule.evaluate(sample([parse("Bad", "/new_items")]))).status).toBe("fail");
  });
  it("counts duplicate short snippets once per page", async () => {
    const duplicate = '<title>Hi</title><meta name="description" content="Short">';
    const unique = `<title>A distinct long enough title</title><meta name="description" content="${"long ".repeat(16)}">`;
    const results = await runAllRules(
      sample([parse(duplicate), parse(duplicate, "/two"), parse(unique, "/three")]),
    );
    for (const id of ["seo-page-title", "seo-meta-description"]) {
      expect(results.find((r) => r.id === id)).toMatchObject({
        status: "fail",
        passedCount: 1,
        failedCount: 2,
        checkedCount: 3,
      });
    }
  });
});

const productPath = "/products/hat";
const productData = (fields: Record<string, unknown>) => ld({ "@type": "Product", ...fields });
const offers = (...values: unknown[]) => productData({ offers: values });
const gallery = (alt: string) => `<media-gallery><img src="/hat.jpg" alt="${alt}"></media-gallery>`;
const title = "<main><h1>Hat</h1></main>";
describe("Catalog, product data and shopping paths", () => {
  testCases([
    [
      "shopify-product-title",
      title,
      "<header><h1>Brand</h1></header><main><h1>Example product title</h1></main>",
      productPath,
    ],
    [
      "shopify-product-media",
      gallery("Hat"),
      '<header><img src="/logo.svg"></header>',
      productPath,
    ],
    ["shopify-product-media-alt", gallery("Navy blue wool hat"), gallery("IMG01.jpg"), productPath],
    [
      "shopify-offer-prices",
      offers({ price: "0.00" }, { priceSpecification: { price: 12 } }),
      offers({ price: 15 }, { price: "$8" }),
      productPath,
    ],
    [
      "shopify-offer-currency",
      offers({ priceCurrency: "CAD" }),
      offers({ priceCurrency: "CAD" }, { priceCurrency: "$" }),
      productPath,
    ],
    [
      "shopify-offer-stock",
      offers({ availability: "https://schema.org/OutOfStock" }),
      offers({ availability: "no" }),
      productPath,
    ],
    [
      "shopify-variant-id",
      '<form id="buy" action="/fr/cart/add"></form><input form="buy" name="id" value="123">',
      '<form action="/cart/add"><input name="id"></form>',
      productPath,
    ],
    [
      "shopify-schema-name",
      title + productData({ name: "Hat navy" }),
      title + productData({ name: "Cardigan" }),
      productPath,
    ],
    [
      "shopify-review-data",
      productData({ aggregateRating: { ratingValue: 4.5, reviewCount: "11" } }),
      productData({ aggregateRating: { ratingValue: 9, reviewCount: 1 } }),
      productPath,
    ],
    [
      "shopify-breadcrumb-links",
      '<nav aria-label="Breadcrumb"><a href="/">Home</a></nav>',
      title,
      productPath,
    ],
    [
      "shopify-collection-heading",
      title,
      "<header><h1>Header</h1></header><main>Items</main>",
      "/fr-ca/collections/hats",
    ],
    [
      "shopify-contact",
      '<a href="mailto:support@example.org">Contact</a>',
      '<a href="/products/contact-lenses">Lenses</a>',
    ],
    [
      "shopify-search",
      '<form action="/fr/search"></form>',
      '<a href="https://other.example/search">Elsewhere</a>',
    ],
    [
      "shopify-cart",
      '<button aria-controls="CartDrawer">Bag</button>',
      '<form action="/cart/add"></form>',
    ],
    [
      "shopify-product-schema",
      ld({
        "@graph": [
          {
            "@type": "ProductGroup",
            name: "Caps",
            hasVariant: [{ "@type": "Product", image: ["cap.jpg"], offers: { price: 1 } }],
          },
        ],
      }),
      offers(null),
      productPath,
    ],
    [
      "shopify-collection-seo",
      '<section class="collection-hero__description">Wool hats</section>',
      title,
      "/collections/hats",
    ],
  ]);
  describe("shopify-offer-currency: static evidence, not checkout currency", () => {
    const probe = async (pages: Page[]) =>
      (
        await runAllRules(sample(pages), [
          ALL_AUDIT_RULES.find((r) => r.id === "shopify-offer-currency")!,
        ])
      )[0];
    it.each([
      [
        "distinct markets",
        offers({ priceCurrency: "CAD", url: "/ca" }, { priceCurrency: "USD", url: "/us" }),
      ],
      [
        "distinct price components",
        offers({ priceCurrency: "CAD", priceSpecification: { priceCurrency: "USD" } }),
      ],
      ["unresolved offer reference", offers({ "@id": "https://catalog.example/offer" })],
      ["unresolved price reference", offers({ priceSpecification: { "@id": "#unseen" } })],
      [
        "conflicting local definitions",
        ld({
          "@graph": [
            { "@type": "Product", offers: { "@id": "#offer" } },
            { "@type": "Offer", "@id": "#offer", priceCurrency: "CAD" },
            { "@type": "Offer", "@id": "#offer", priceCurrency: "USD" },
          ],
        }),
      ],
      ["malformed JSON-LD only", '<script type="application/ld+json">{</script>'],
    ])("leaves %s unscored for manual review", async (_, html) => {
      const r = await probe([parse(html, productPath)]);
      expect(r).toMatchObject({
        status: "unknown",
        manualReviewRequired: true,
        failedCount: 0,
        checkedCount: 0,
      });
      expect(r.passRatio).toBeUndefined();
      expect(r.evidence[0]?.url).toBe("https://shop.example" + productPath);
    });
    it("resolves local offer and price specification references without interpreting adjacent entities", async () => {
      const html = ld({
        "@graph": [
          { "@type": "Product", offers: { "@id": "#offer" } },
          { "@type": "Offer", "@id": "#offer", priceSpecification: { "@id": "#price" } },
          { "@type": "UnitPriceSpecification", "@id": "#price", priceCurrency: "USD" },
          { "@type": "Offer", priceCurrency: "$" },
        ],
      });
      expect(await probe([parse(html, productPath)])).toMatchObject({
        status: "pass",
        passedCount: 1,
      });
    });
    it("keeps separate sampled market URLs independent", async () => {
      expect(
        await probe([
          parse(offers({ priceCurrency: "USD" }), "/en-us" + productPath),
          parse(offers({ priceCurrency: "CAD" }), "/fr-ca" + productPath),
        ]),
      ).toMatchObject({ status: "pass", checkedCount: 2, passedCount: 2 });
    });
    it("does not hide a known invalid page behind mixed or incomplete evidence", async () => {
      const r = await probe([
        parse(offers({ priceCurrency: "CAD" }), productPath),
        parse(offers({ priceCurrency: "CAD" }, { priceCurrency: "USD" }), productPath + "-mixed"),
        parse(offers({ "@id": "#unresolved" }, { price: 12 }), productPath + "-missing"),
      ]);
      expect(r).toMatchObject({
        status: "fail",
        checkedCount: 2,
        failedCount: 1,
        passedCount: 1,
        passRatio: 0.5,
      });
      expect(r.evidence.find((e) => e.url.endsWith("-missing"))?.detail).toContain(
        "no priceCurrency",
      );
    });
    it("does not use a bare dollar sign in visible text as proof about markup or checkout", async () => {
      expect(await probe([parse("<main>$25</main>", productPath)])).toMatchObject({
        status: "not_applicable",
        checkedCount: 0,
      });
    });
  });
  it("validates aggregate ranges without requiring a single stock status", async () => {
    const page = parse(
      offers({ "@type": "AggregateOffer", lowPrice: 35, highPrice: 2 }),
      productPath,
    );
    const results = await runAllRules(sample([page]));
    expect(results.find((r) => r.id === "shopify-offer-prices")?.status).toBe("fail");
    expect(results.find((r) => r.id === "shopify-offer-stock")?.status).toBe("not_applicable");
  });
  it("resolves references to standalone offers and detects an invalid second variant", async () => {
    const page = parse(
      ld({
        "@graph": [
          { "@type": "Product", offers: [{ "@id": "#one" }, { "@id": "#two" }] },
          { "@type": "Offer", "@id": "#one", price: 1 },
          { "@type": "Offer", "@id": "#two", price: -2 },
        ],
      }),
      productPath,
    );
    const results = await runAllRules(sample([page]));
    expect(results.find((r) => r.id === "shopify-offer-prices")?.evidence[0].detail).toContain(
      "1 of 2",
    );
  });
  it("does not mistake visiting a policy through a sitemap or incidental URL strings for footer links", async () => {
    const pages = [
      parse('<a href="/pages/photos?return=shipping&amp;privacy=yes">Photos</a>'),
      parse("Terms", "/policies/terms-of-service"),
    ];
    const results = await runAllRules(sample(pages));
    expect(results.find((r) => r.id === "shopify-policy-links")?.failedCount).toBe(4);
  });
});

describe("Policy discovery and HTTP evidence", () => {
  const rule = ALL_AUDIT_RULES.find((r) => r.id === "shopify-policy-links")!;
  const shipping = "/policies/shipping-policy";
  const other = [
    "/policies/privacy-policy",
    "/fr/policies/refund-policy",
    "/en-ca/policies/terms-of-service",
  ];
  const footer = other.map((path) => '<a href="' + path + '">Lire</a>').join("");
  async function check(
    anchors: string,
    observations: Array<[string, number | null, (string | null)?]> = [],
  ) {
    const page = parse("<footer>" + footer + anchors + "</footer>");
    const [result] = await runAllRules(
      sample([page, ...other.map((path) => parse("Policy", path))], {
        internalLinkChecks: observations.map(([path, status, final = path]) => ({
          url: new URL(path, page.finalUrl).href,
          finalUrl: final === null ? undefined : new URL(final, page.finalUrl).href,
          sourcePageUrl: page.finalUrl,
          status,
        })),
      }),
      [rule],
    );
    return result;
  }
  it("does not treat shipping protection, even a labeled product, as a policy", async () => {
    const result = await check(
      '<a href="/products/shipping-protection">Shipping Protection</a>' +
        '<a href="/fr/products/offer">Shipping Policy</a>' +
        '<a href="/collections/shipping">Free shipping</a>' +
        '<a href="https://elsewhere.example/policies/shipping-policy">Shipping Policy</a>',
      [
        ["/products/shipping-protection", 200],
        ["/fr/products/offer", 200],
      ],
    );
    expect(result).toMatchObject({
      status: "fail",
      passedCount: 3,
      failedCount: 1,
      checkedCount: 4,
      passRatio: 0.75,
    });
    expect(result.evidence[0].detail).toMatch(/No recognizable Shipping/);
  });
  it("recognizes localized canonical paths and explicit custom labels, excluding tracking and fragments", async () => {
    const result = await check(
      '<a href="/fr/pages/livraison?utm_source=demo#zones">Shipping Policy</a>',
      [["/fr/pages/livraison", 200]],
    );
    expect(result).toMatchObject({
      status: "pass",
      checkedCount: 4,
      passedCount: 4,
      failedCount: 0,
      evidence: [],
    });
  });
  it.each([404, 410])(
    "rejects HTTP %i without double counting repeated anchors",
    async (status) => {
      const result = await check(('<a href="' + shipping + '">Shipping</a>').repeat(2), [
        [shipping, status],
      ]);
      expect(result).toMatchObject({
        status: "fail",
        checkedCount: 4,
        passedCount: 3,
        failedCount: 1,
        passRatio: 0.75,
      });
      expect(result.evidence).toEqual([
        {
          url: "https://shop.example" + shipping,
          detail: expect.stringContaining("HTTP " + status),
        },
      ]);
      expect(calculateScoreBreakdown([result]).overall).toBe(75);
    },
  );
  it.each([
    ["/", "unknown"],
    ["/fr", "unknown"],
    ["/products/free-shipping", "unknown"],
    ["/policies/refund-policy", "unknown"],
    ["/pages/mystery", "unknown"],
    ["https://outside.example/policies/shipping-policy", "unknown"],
    [null, "unknown"],
    ["/fr-ca/policies/shipping-policy", "pass"],
  ] as const)(
    "requires destination evidence for a shipping link ending at %s",
    async (final, status) => {
      const result = await check('<a href="' + shipping + '">Shipping</a>', [
        [shipping, 200, final],
      ]);
      expect(result).toMatchObject({
        status,
        passedCount: status === "pass" ? 4 : 3,
        checkedCount: status === "pass" ? 4 : 3,
        failedCount: 0,
        manualReviewRequired: status !== "pass",
      });
      if (status === "unknown") expect(calculateScoreBreakdown([result]).overall).toBeNull();
    },
  );

  it("accepts a redirect to a separately recognized, custom-labeled destination", async () => {
    const custom = "/fr/pages/livraison";
    const result = await check(
      '<a href="' + shipping + '">Shipping</a><a href="' + custom + '">Shipping Policy</a>',
      [[shipping, 200, custom]],
    );
    expect(result).toMatchObject({ status: "pass", passedCount: 4 });
  });

  it("accepts a measured working alternative to a stale link", async () => {
    const result = await check(
      '<a href="' + shipping + '">Shipping</a><a href="/pages/delivery">Shipping Policy</a>',
      [
        [shipping, 404],
        ["/pages/delivery", 200],
      ],
    );
    expect(result).toMatchObject({ status: "pass", passedCount: 4, checkedCount: 4 });
  });
  it.each([
    [undefined, false],
    [403, true],
    [503, false],
  ] as const)(
    "keeps a broken link and an inconclusive alternative distinct (%s)",
    async (status, reverse) => {
      const alternate = "/pages/delivery";
      const anchors = [
        '<a href="' + shipping + '">Shipping</a>',
        '<a href="' + alternate + '">Shipping Policy</a>',
      ];
      const result = await check((reverse ? anchors.reverse() : anchors).join(""), [
        [shipping, 410],
        ...(status === undefined ? [] : [[alternate, status] as [string, number]]),
      ]);
      expect(result).toMatchObject({
        status: "unknown",
        passedCount: 3,
        failedCount: 0,
        checkedCount: 3,
        manualReviewRequired: true,
      });
      expect(result.evidence).toEqual(
        expect.arrayContaining([
          { url: "https://shop.example" + shipping, detail: expect.stringContaining("HTTP 410") },
          {
            url: "https://shop.example" + alternate,
            detail: expect.stringContaining("not verified"),
          },
        ]),
      );
      expect(calculateScoreBreakdown([result]).overall).toBeNull();
    },
  );
  it("fails one policy type once when all its distinct destinations are known broken", async () => {
    const result = await check(
      '<a href="' + shipping + '">Shipping</a><a href="/pages/delivery">Shipping Policy</a>',
      [
        [shipping, 404],
        ["/pages/delivery", 410],
      ],
    );
    expect(result).toMatchObject({
      status: "fail",
      passedCount: 3,
      failedCount: 1,
      checkedCount: 4,
    });
  });
  it.each([undefined, null, 403, 429, 503])(
    "does not reward or punish a link with inconclusive evidence (%s)",
    async (status) => {
      const result = await check(
        '<a href="' + shipping + '">Shipping</a>',
        status === undefined ? [] : [[shipping, status]],
      );
      expect(result).toMatchObject({
        status: "unknown",
        checkedCount: 3,
        passedCount: 3,
        failedCount: 0,
        manualReviewRequired: true,
      });
      expect(result.evidence[0].detail).toContain("not verified");
      expect(result.passRatio).toBeUndefined();
      expect(calculateScoreBreakdown([result])).toMatchObject({
        overall: null,
        coveragePercent: 0,
      });
    },
  );
  it("keeps real failures visible while excluding unverified links from partial credit", async () => {
    const [result] = await runAllRules(sample([parse(footer), parse("Policy", other[0])]), [rule]);
    expect(result).toMatchObject({
      status: "fail",
      passedCount: 1,
      failedCount: 1,
      checkedCount: 2,
      passRatio: 0.5,
      manualReviewRequired: true,
    });
    expect(result.summary).toContain("2 not verified");
  });
});

describe("Performance opportunities", () => {
  const script = (n: number) => `<script src="/bundle-${n}.js"></script>`;
  testCases([
    [
      "perf-image-dimensions",
      '<img src="/a.png" width="2" height="1">',
      '<img src="/a.png" width="0" height="40">',
    ],
    [
      "perf-priority-image-lazy",
      '<img src="/hero.jpg" fetchpriority="high">',
      '<img src="/hero.jpg" fetchpriority="high" loading="lazy">',
    ],
    [
      "perf-responsive-sizes",
      '<img src="/a.jpg" srcset="/a.jpg 300w" sizes="30vw">',
      '<img src="/a.jpg" srcset="/a.jpg 300w">',
    ],
    ["perf-script-count", script(1), Array.from({ length: 21 }, (_, n) => script(n)).join("")],
    ["perf-duplicate-scripts", script(1) + script(2), script(1) + script(1)],
    [
      "perf-font-preload",
      '<link rel="preload" as="font" href="/font.woff2" crossorigin>',
      '<link rel="preload" as="font" href="/font.woff2">',
    ],
    ["perf-dom-size", "<div>OK</div>", "<div></div>".repeat(1500)],
  ]);
  it("reads observed response headers without inferring transfer savings", async () => {
    const html = "<main>" + "x".repeat(17 * 1024) + "</main>";
    const pages = [
      parse(html, "/", { "cache-control": "private, no-store", "content-encoding": "br" }),
      parse(html, "/other"),
    ];
    for (const id of ["perf-html-cache-policy", "perf-html-compression"]) {
      const rule = ALL_AUDIT_RULES.find((r) => r.id === id)!;
      expect(await rule.evaluate(sample(pages))).toMatchObject({
        status: "fail",
        checkedCount: 2,
        failedCount: 1,
        passedCount: 1,
      });
      expect((await rule.evaluate(sample([pages[0]]))).status).toBe("pass");
    }
  });
  it("never passes partial or unavailable transfer data, but recognizes a measured overrun", async () => {
    const page = parse("OK");
    const rule = ALL_AUDIT_RULES.find((r) => r.id === "perf-page-transfer")!;
    const ctx = sample([page]);
    expect((await rule.evaluate(ctx)).status).toBe("unknown");
    const resourceTotals = {
      pageUrl: page.finalUrl,
      observedRequests: 2,
      measuredRequests: 1,
      measuredTransferBytes: 256,
      thirdPartyMeasuredBytes: null,
      byType: { script: 256, image: 0, font: 0, style: 0, other: 0, document: 0 },
    };
    ctx.playwright = {
      used: true,
      metrics: [
        {
          url: page.finalUrl,
          ttfbMs: null,
          fcpMs: null,
          lcpMs: null,
          cls: null,
          hasSkipLink: false,
          positiveTabindexCount: 0,
          interactiveWithoutNameCount: 0,
          axeViolations: [],
          axeIncomplete: [],
          resourceTotals,
        },
      ],
    };
    expect((await rule.evaluate(ctx)).status).toBe("unknown");
    resourceTotals.measuredTransferBytes = 3 * 1024 * 1024;
    expect((await rule.evaluate(ctx)).status).toBe("fail");
    resourceTotals.measuredTransferBytes = 2000;
    resourceTotals.measuredRequests = 2;
    expect((await rule.evaluate(ctx)).status).toBe("pass");
  });
});

describe("Rule registry integrity", () => {
  it("supplies metadata, bounded ratios and actionable evidence for the complete registry", async () => {
    const pages = [
      parse('<main><a href="/products/hat">Shop</a></main>'),
      parse(title, productPath),
      parse("Hats", "/collections/hats"),
    ];
    const results = await runAllRules(sample(pages));
    expect(new Set(results.map((r) => r.id)).size).toBeGreaterThanOrEqual(75);
    for (const result of results) {
      expect(result.name, result.id).toBeTruthy();
      expect(result.description, result.id).toBeTruthy();
      expect(result.whyItMatters, result.id).toBeTruthy();
      expect(result.docsUrl, result.id).toMatch(/^https:\/\//);
      expect(result.recommendation, result.id).toBeTruthy();
      expect(result.fixSteps.length, result.id).toBeGreaterThan(0);
      expect(result.shopifyFixSteps?.length, result.id).toBeGreaterThan(0);
      expect(["confirmed", "recommendation", "heuristic"], result.id).toContain(result.assessment);
      expect(result.summary, result.id).not.toMatch(/unexpected error/i);
      if (result.status === "fail")
        expect(result.affectedUrls.length, result.id).toBeGreaterThan(0);
      if (result.status === "pass" || result.status === "fail") {
        expect(result.checkedCount, result.id).toBe(result.passedCount + result.failedCount);
        expect(result.passRatio, result.id).toBeGreaterThanOrEqual(0);
        expect(result.passRatio, result.id).toBeLessThanOrEqual(1);
      } else expect(result.passRatio, result.id).toBeUndefined();
    }
  });
  it("isolates invalid or throwing rule extensions and preserves caller order", async () => {
    const rule = ALL_AUDIT_RULES[0];
    const results = await runAllRules(sample([parse("test")]), [
      {
        ...rule,
        id: "throws",
        evaluate() {
          throw new Error("internal details");
        },
      },
      {
        ...rule,
        id: "bad-ratio",
        evaluate: () => ({ status: "pass", summary: "Bad", passRatio: 2 }),
      },
      {
        ...rule,
        id: "skip",
        evaluate: () => ({ status: "not_applicable", summary: "N/A", passRatio: 1 }),
      },
      { ...rule, id: "ok", evaluate: () => ({ status: "pass", summary: "OK", checkedCount: 1 }) },
    ]);
    expect(results.map((r) => r.status)).toEqual(["unknown", "unknown", "not_applicable", "pass"]);
    expect(JSON.stringify(results)).not.toContain("internal details");
    expect(results[2].passRatio).toBeUndefined();
  });
});
