import { describe, expect, it } from "vitest";
import { detectShopify, parseHtmlPage } from "@shopaudit/core";

const SHOPIFY_HTML = `<!doctype html>
<html lang="en">
<head>
  <title>Canvas Tote Bag — Acme Goods</title>
  <meta name="description" content="Durable 18oz organic cotton canvas tote bag handcrafted for everyday carry." />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <link rel="canonical" href="https://acme-goods.com/products/canvas-tote" />
  <meta property="og:title" content="Canvas Tote Bag" />
  <meta property="og:description" content="Durable organic cotton tote." />
  <meta property="og:image" content="https://cdn.shopify.com/s/files/1/0001/tote.webp" />
  <meta property="og:type" content="product" />
  <script>
    var Shopify = Shopify || {};
    Shopify.shop = "acme-goods.myshopify.com";
    Shopify.theme = {"name":"Dawn","id":12345};
  </script>
  <script type="application/ld+json">
  {
    "@context": "https://schema.org/",
    "@type": "Product",
    "name": "Canvas Tote Bag",
    "image": "https://cdn.shopify.com/s/files/1/0001/tote.webp",
    "description": "Crafted from 18oz organic cotton duck canvas with reinforced leather handles and an interior zip pocket for laptops up to 15 inches. Built for daily commuting and weekend errands.",
    "offers": {
      "@type": "Offer",
      "price": "68.00",
      "priceCurrency": "USD",
      "availability": "https://schema.org/InStock"
    }
  }
  </script>
</head>
<body>
  <main id="MainContent">
    <div class="shopify-section">
      <h1>Canvas Tote Bag</h1>
      <div class="product__description">
        Crafted from 18oz organic cotton duck canvas with reinforced leather handles and an interior zip pocket for laptops up to 15 inches. Built for daily commuting, studio gear, and weekend errands with lifetime seam repair guarantee.
      </div>
      <img src="https://cdn.shopify.com/s/files/1/0001/tote.webp" srcset="https://cdn.shopify.com/s/files/1/0001/tote-800.webp 800w" width="800" height="800" alt="Acme Canvas Tote Bag in natural olive" />
    </div>
    <form action="/search">
      <label for="q">Search</label>
      <input id="q" type="search" name="q" />
    </form>
  </main>
  <footer>
    <a href="/policies/privacy-policy">Privacy Policy</a>
    <a href="/policies/refund-policy">Refund Policy</a>
    <a href="/policies/terms-of-service">Terms of Service</a>
    <a href="/policies/shipping-policy">Shipping Policy</a>
  </footer>
</body>
</html>`;

describe("HTML parser and Shopify detection", () => {
  it("parses Shopify product page metadata, JSON-LD, images, and forms", () => {
    const parsed = parseHtmlPage({
      url: "https://acme-goods.com/products/canvas-tote",
      finalUrl: "https://acme-goods.com/products/canvas-tote",
      status: 200,
      headers: { "x-shopid": "99887766", "content-type": "text/html" },
      body: SHOPIFY_HTML,
      byteLength: Buffer.byteLength(SHOPIFY_HTML),
      durationMs: 120,
      redirected: false,
    });

    expect(parsed.pageType).toBe("product");
    expect(parsed.title).toBe("Canvas Tote Bag — Acme Goods");
    expect(parsed.headings).toEqual([{ level: 1, text: "Canvas Tote Bag" }]);
    expect(parsed.jsonLdObjects).toHaveLength(1);
    expect(parsed.productDescriptionWordCount).toBeGreaterThan(25);
    expect(parsed.formControls[0]?.hasLabelFor).toBe(true);

    const shopify = detectShopify(parsed, "User-agent: *\nDisallow: /checkouts/");
    expect(shopify.isShopify).toBe(true);
    expect(shopify.confidence).toBe("high");
    expect(shopify.themeName).toBe("Dawn");
    expect(shopify.myshopifyDomain).toBe("acme-goods.myshopify.com");
  });
});
