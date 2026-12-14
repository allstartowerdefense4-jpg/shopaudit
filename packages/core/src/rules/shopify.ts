import type { EvidenceItem } from "@shopaudit/shared";
import type { AuditRule } from "./types.js";

function findProductSchemas(obj: Record<string, unknown>): Array<Record<string, unknown>> {
  const results: Array<Record<string, unknown>> = [];
  const typeVal = obj["@type"];
  const isProduct =
    typeVal === "Product" || (Array.isArray(typeVal) && typeVal.includes("Product"));
  if (isProduct) results.push(obj);

  if (Array.isArray(obj["@graph"])) {
    for (const item of obj["@graph"]) {
      if (item && typeof item === "object") {
        results.push(...findProductSchemas(item as Record<string, unknown>));
      }
    }
  }
  return results;
}

export const shopifyRules: AuditRule[] = [
  {
    id: "shopify-platform-detection",
    name: "Shopify Platform & Storefront Signals",
    category: "shopify",
    description:
      "Detects whether the audited URL is a live Shopify storefront and records platform/theme metadata.",
    severity: "low",
    difficulty: "easy",
    whyItMatters:
      "ShopAudit tailors structured data, CDN image, collection, and policy recommendations specifically to Shopify themes and Liquid templates.",
    recommendation:
      "Ensure the target URL points to your live, password-free public Shopify storefront.",
    fixSteps: [
      "Verify the URL points to the public storefront rather than a staging or password-protected preview.",
    ],
    shopifyFixSteps: [
      "Disable storefront password protection under Online Store → Preferences before running a public SEO audit.",
    ],
    docsUrl: "https://shopify.dev/docs/storefronts/themes",
    evaluate(ctx) {
      if (ctx.shopify.isShopify) {
        return {
          status: "pass",
          checkedCount: 1,
          passedCount: 1,
          failedCount: 0,
          summary: `Confirmed Shopify storefront (${ctx.shopify.confidence} confidence${ctx.shopify.themeName ? `, theme "${ctx.shopify.themeName}"` : ""}).`,
          evidence: ctx.shopify.signals.map((sig) => ({
            url: ctx.finalUrl,
            detail: sig,
          })),
        };
      }

      return {
        status: "fail",
        checkedCount: 1,
        passedCount: 0,
        failedCount: 1,
        summary: `Strong Shopify platform signals were not detected (confidence: ${ctx.shopify.confidence}).`,
        evidence: [
          {
            url: ctx.finalUrl,
            detail:
              ctx.shopify.signals.length > 0
                ? `Weak signals only: ${ctx.shopify.signals.join("; ")}`
                : "No Shopify headers, cdn.shopify.com assets, or Shopify.theme globals found.",
          },
        ],
      };
    },
  },
  {
    id: "shopify-product-schema",
    name: "Product Structured Data & Availability Schema",
    category: "shopify",
    description:
      "Validates that crawled product pages include JSON-LD Product schema with name, image, offers, price, priceCurrency, and availability.",
    severity: "critical",
    difficulty: "moderate",
    whyItMatters:
      "Valid Product JSON-LD enables Google Rich Results (price, in-stock status, and review stars) and powers Google Merchant Center automatic item updates.",
    recommendation:
      "Ensure every product page outputs valid schema.org/Product JSON-LD including offers.price, offers.priceCurrency, and offers.availability.",
    fixSteps: [
      "Add <script type=\"application/ld+json\"> with @type: \"Product\" on product templates.",
      "Include name, image, description, and an Offer/AggregateOffer with price, priceCurrency, and availability (InStock / OutOfStock).",
      "Validate with Google's Rich Results Test.",
    ],
    shopifyFixSteps: [
      "Modern Shopify OS 2.0 themes (e.g., Dawn) include {{ product | structured_data }} inside main-product.liquid.",
      "If using an older or custom theme, replace broken manual JSON-LD snippets with {{ product | structured_data }}.",
    ],
    docsUrl: "https://developers.google.com/search/docs/appearance/structured-data/product",
    evaluate(ctx) {
      const productPages = ctx.pages.filter((p) => p.pageType === "product");
      if (productPages.length === 0) {
        return {
          status: "unknown",
          summary: "No product pages (/products/*) were discovered during the crawl.",
          unknownReason: "Storefront crawl did not include any /products/* URLs.",
        };
      }

      const evidence: EvidenceItem[] = [];
      let passed = 0;

      for (const page of productPages) {
        const schemas = page.jsonLdObjects.flatMap(findProductSchemas);
        if (schemas.length === 0) {
          evidence.push({
            url: page.finalUrl,
            detail: "No JSON-LD Product schema found on product page.",
          });
          continue;
        }

        const product = schemas[0];
        const missing: string[] = [];
        if (!product.name) missing.push("name");
        if (!product.image) missing.push("image");

        const rawOffers = product.offers;
        const offerList = Array.isArray(rawOffers)
          ? rawOffers
          : rawOffers && typeof rawOffers === "object"
            ? [rawOffers]
            : [];

        if (offerList.length === 0) {
          missing.push("offers");
        } else {
          const firstOffer = offerList[0] as Record<string, unknown>;
          if (firstOffer.price === undefined && firstOffer.lowPrice === undefined) {
            missing.push("offers.price");
          }
          if (!firstOffer.priceCurrency) missing.push("offers.priceCurrency");
          if (!firstOffer.availability) missing.push("offers.availability");
        }

        if (missing.length > 0) {
          evidence.push({
            url: page.finalUrl,
            detail: `Product JSON-LD is missing required field(s): ${missing.join(", ")}`,
          });
        } else {
          passed += 1;
        }
      }

      return {
        status: evidence.length === 0 ? "pass" : "fail",
        checkedCount: productPages.length,
        passedCount: passed,
        failedCount: evidence.length,
        summary:
          evidence.length === 0
            ? `All ${productPages.length} sampled product page(s) have complete Product & availability schema.`
            : `${evidence.length} of ${productPages.length} product page(s) have missing or incomplete Product JSON-LD.`,
        evidence,
      };
    },
  },
  {
    id: "shopify-collection-seo",
    name: "Collection Page SEO & Introductory Copy",
    category: "shopify",
    description:
      "Evaluates /collections/* pages for unique titles, meta descriptions, and descriptive copy.",
    severity: "high",
    difficulty: "easy",
    whyItMatters:
      "Collection pages target your highest-volume commercial category keywords (e.g., 'leather Chelsea boots'). Empty collections with no intro text struggle to rank.",
    recommendation:
      "Add custom SEO titles, meta descriptions, and at least 30–100 words of helpful buying context to each major collection page.",
    fixSteps: [
      "Ensure each collection has a unique <title> and meta description.",
      "Add a short, buyer-focused collection description above or below the product grid.",
    ],
    shopifyFixSteps: [
      "In Shopify Admin → Products → Collections, fill out both the Collection Description and Search Engine Listing fields.",
      "Make sure your theme's main-collection-banner.liquid renders {{ collection.description }}.",
    ],
    docsUrl: "https://help.shopify.com/en/manual/products/collections",
    evaluate(ctx) {
      const collections = ctx.pages.filter((p) => p.pageType === "collection");
      if (collections.length === 0) {
        return {
          status: "unknown",
          summary: "No collection pages (/collections/*) were discovered during the crawl.",
          unknownReason: "Storefront crawl did not include any /collections/* URLs.",
        };
      }

      const evidence: EvidenceItem[] = [];
      let passed = 0;

      for (const page of collections) {
        const issues: string[] = [];
        if (!page.title) issues.push("missing <title>");
        if (!page.metaDescription) issues.push("missing meta description");
        if (page.mainWordCount < 40) {
          issues.push(`very thin content (${page.mainWordCount} words in main area)`);
        }

        if (issues.length > 0) {
          evidence.push({
            url: page.finalUrl,
            detail: `Collection SEO gaps: ${issues.join(", ")}.`,
          });
        } else {
          passed += 1;
        }
      }

      return {
        status: evidence.length === 0 ? "pass" : "fail",
        checkedCount: collections.length,
        passedCount: passed,
        failedCount: evidence.length,
        summary:
          evidence.length === 0
            ? `All ${collections.length} sampled collection page(s) have metadata and descriptive copy.`
            : `${evidence.length} of ${collections.length} collection page(s) have SEO or thin-content issues.`,
        evidence,
      };
    },
  },
  {
    id: "shopify-policy-links",
    name: "Essential Store Policy Links (Privacy, Refund, Terms, Shipping)",
    category: "shopify",
    description:
      "Checks that the storefront links to or serves reachable Privacy, Refund/Return, Terms of Service, and Shipping policies.",
    severity: "high",
    difficulty: "easy",
    whyItMatters:
      "Missing store policies hurt shopper trust, fail Google Merchant Center verification requirements, and expose merchants to payment-gateway compliance issues.",
    recommendation:
      "Publish and link Privacy Policy, Refund/Return Policy, Terms of Service, and Shipping Policy in your storefront footer.",
    fixSteps: [
      "Publish all 4 core policy pages and ensure they return HTTP 200.",
      "Add visible links to each policy in the global footer navigation.",
    ],
    shopifyFixSteps: [
      "Go to Shopify Admin → Settings → Policies and generate or customize Privacy, Refund, Terms of Service, and Shipping policies.",
      "Add them to your Footer menu under Online Store → Navigation → Footer menu.",
    ],
    docsUrl: "https://help.shopify.com/en/manual/checkout-settings/refund-privacy-tos",
    evaluate(ctx) {
      if (ctx.pages.length === 0) {
        return {
          status: "unknown",
          summary: "No pages crawled.",
          unknownReason: "Crawl returned zero HTML pages.",
        };
      }

      const allUrlsAndLinks = new Set<string>();
      for (const page of ctx.pages) {
        allUrlsAndLinks.add(page.finalUrl.toLowerCase());
        for (const link of page.links) {
          if (link.isInternal) {
            allUrlsAndLinks.add(`${link.resolvedUrl.toLowerCase()} ${link.text.toLowerCase()}`);
          }
        }
      }
      const combined = Array.from(allUrlsAndLinks).join("\n");

      const policies: Array<{ key: string; label: string; pattern: RegExp }> = [
        { key: "privacy", label: "Privacy Policy", pattern: /privacy/i },
        { key: "refund", label: "Refund / Return Policy", pattern: /(refund|return)/i },
        { key: "terms", label: "Terms of Service", pattern: /(terms|tos)/i },
        { key: "shipping", label: "Shipping Policy", pattern: /shipping/i },
      ];

      const evidence: EvidenceItem[] = [];
      let foundCount = 0;

      for (const pol of policies) {
        if (pol.pattern.test(combined)) {
          foundCount += 1;
        } else {
          evidence.push({
            url: ctx.finalUrl,
            detail: `No link or page found for ${pol.label}.`,
          });
        }
      }

      return {
        status: evidence.length === 0 ? "pass" : "fail",
        checkedCount: policies.length,
        passedCount: foundCount,
        failedCount: evidence.length,
        summary:
          evidence.length === 0
            ? "All 4 essential store policies (Privacy, Refund/Return, Terms, Shipping) were detected."
            : `Missing links or pages for ${evidence.length} of 4 recommended store policies.`,
        evidence,
      };
    },
  },
  {
    id: "shopify-product-description-quality",
    name: "Product Description Depth & Duplicate Copy Detection",
    category: "shopify",
    description:
      "Checks sampled product pages for thin descriptions (<40 words) and duplicate descriptions reused verbatim across products.",
    severity: "medium",
    difficulty: "moderate",
    whyItMatters:
      "Manufacturer-copied or ultra-short product descriptions fail to answer buyer questions (sizing, materials, care) and create duplicate-content SEO weakness.",
    recommendation:
      "Write original, benefit-driven product descriptions (at least 50–150 words) tailored to each SKU with specs, materials, and use cases.",
    fixSteps: [
      "Expand thin product descriptions to cover features, dimensions, materials, and FAQs.",
      "Rewrite identical copy shared across multiple distinct products.",
    ],
    shopifyFixSteps: [
      "Edit each product in Shopify Admin → Products and enrich the Description field.",
      "Use Shopify metafields for structured specs (dimensions, fabric care) rendered consistently by your theme.",
    ],
    docsUrl: "https://help.shopify.com/en/manual/products/details",
    evaluate(ctx) {
      const productPages = ctx.pages.filter((p) => p.pageType === "product");
      if (productPages.length === 0) {
        return {
          status: "unknown",
          summary: "No product pages (/products/*) were crawled.",
          unknownReason: "Storefront crawl did not include any /products/* URLs.",
        };
      }

      const evidence: EvidenceItem[] = [];
      const textMap = new Map<string, string[]>();
      let passed = 0;

      for (const page of productPages) {
        const words = page.productDescriptionWordCount ?? 0;
        const text = (page.productDescriptionText ?? "").toLowerCase();
        if (text.length > 20) {
          textMap.set(text, [...(textMap.get(text) ?? []), page.finalUrl]);
        }

        if (words < 40) {
          evidence.push({
            url: page.finalUrl,
            detail: `Product description is thin (${words} words detected; >= 40 words recommended).`,
            value: words,
          });
        } else {
          passed += 1;
        }
      }

      for (const [, urls] of textMap.entries()) {
        if (urls.length > 1) {
          for (const url of urls) {
            evidence.push({
              url,
              detail: `Identical product description detected across ${urls.length} product pages.`,
            });
          }
          passed = Math.max(0, passed - urls.length);
        }
      }

      return {
        status: evidence.length === 0 ? "pass" : "fail",
        checkedCount: productPages.length,
        passedCount: passed,
        failedCount: productPages.length - passed,
        summary:
          evidence.length === 0
            ? `All ${productPages.length} sampled product page(s) have unique, substantive descriptions.`
            : `Found ${evidence.length} product description quality/duplication issue(s).`,
        evidence,
      };
    },
  },
  {
    id: "shopify-image-cdn-dimensions",
    name: "Responsive Image Srcset & Sized CDN URLs",
    category: "shopify",
    description:
      "Checks that storefront images declare responsive srcset attributes rather than forcing mobile devices to download full-width desktop assets.",
    severity: "medium",
    difficulty: "moderate",
    whyItMatters:
      "Without responsive srcset sizes, a mobile shopper on cellular data downloads the same 2000px desktop hero image, hurting mobile speed and Core Web Vitals.",
    recommendation:
      "Use responsive srcset and sizes attributes on product and editorial images so browsers download the smallest sharp variant.",
    fixSteps: [
      "Ensure product card and hero <img> elements include srcset and sizes attributes.",
      "Avoid hardcoded single-URL <img src=\"...\"> tags for large theme imagery.",
    ],
    shopifyFixSteps: [
      "Replace manual <img src=\"{{ image | img_url: 'master' }}\"> with {{ image | image_url: width: 1500 | image_tag: widths: '375, 550, 750, 1100, 1500' }}.",
    ],
    docsUrl: "https://shopify.dev/docs/api/liquid/filters/image_tag",
    evaluate(ctx) {
      if (ctx.pages.length === 0) {
        return {
          status: "unknown",
          summary: "No pages crawled.",
          unknownReason: "Crawl returned zero HTML pages.",
        };
      }

      const evidence: EvidenceItem[] = [];
      let totalImages = 0;
      let withSrcset = 0;

      for (const page of ctx.pages) {
        const candidateImgs = page.images.filter(
          (i) => !i.resolvedUrl.endsWith(".svg") && !i.resolvedUrl.includes("pixel"),
        );
        if (candidateImgs.length === 0) continue;

        let missingOnPage = 0;
        for (const img of candidateImgs) {
          totalImages += 1;
          if (img.srcset) {
            withSrcset += 1;
          } else {
            missingOnPage += 1;
          }
        }

        if (missingOnPage > Math.ceil(candidateImgs.length * 0.4)) {
          evidence.push({
            url: page.finalUrl,
            detail: `${missingOnPage} of ${candidateImgs.length} raster images lack a responsive srcset attribute.`,
            value: missingOnPage,
          });
        }
      }

      if (totalImages === 0) {
        return {
          status: "unknown",
          summary: "No raster images found to inspect responsive srcset attributes.",
          unknownReason: "Zero raster <img> elements found on crawled pages.",
        };
      }

      return {
        status: evidence.length === 0 ? "pass" : "fail",
        checkedCount: totalImages,
        passedCount: withSrcset,
        failedCount: totalImages - withSrcset,
        summary:
          evidence.length === 0
            ? `${withSrcset} of ${totalImages} raster images use responsive srcset attributes.`
            : `Significant portion of images (${totalImages - withSrcset}/${totalImages}) lack responsive srcset attributes.`,
        evidence,
      };
    },
  },
];
