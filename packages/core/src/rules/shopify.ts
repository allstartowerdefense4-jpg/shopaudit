import type { EvidenceItem } from "@shopaudit/shared";
import type { AuditRule } from "./types.js";

import { pageRule, UNMEASURED } from "./pageRule.js";
import { schema } from "./structuredData.js";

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
      "Audit only the approved public storefront. Keep private preview and staging stores protected.",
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
  pageRule({
    id: "shopify-product-schema",
    name: "Product identity and offers in JSON-LD",
    category: "shopify",
    description:
      "Checks product pages for Product or ProductGroup JSON-LD with a name, image and offer. Offer fields are assessed separately.",
    severity: "high",
    assessment: "recommendation",
    difficulty: "moderate",
    whyItMatters:
      "Clear product identity, photos and sale offers help search engines understand your catalog.",
    fix: "Provide a named product entity with a representative image and one or more current offers.",
    shopify:
      "Review {{ product | structured_data }} in the product template before adding any duplicate app markup.",
    docsUrl: "https://developers.google.com/search/docs/appearance/structured-data/product",
    check: (page) => {
      if (page.pageType !== "product") return null;
      const { products, groups, offers } = schema(page);
      const entities = [...groups, ...products];
      if (!entities.length) return "No Product or ProductGroup found in JSON-LD.";
      const missing: string[] = [];
      if (!entities.some((p) => typeof p.name === "string" && p.name.trim())) missing.push("name");
      if (!entities.some((p) => (Array.isArray(p.image) ? p.image.length : !!p.image)))
        missing.push("image");
      if (!offers.length) missing.push("offers");
      if (missing.length) return "Product JSON-LD lacks " + missing.join(", ") + ".";
    },
  }),
  pageRule({
    id: "shopify-collection-seo",
    name: "Collection introduction",
    category: "shopify",
    description:
      "Looks for introductory copy in common collection description blocks, not text from an entire product grid.",
    severity: "low",
    assessment: "heuristic",
    difficulty: "easy",
    whyItMatters: "An introduction helps shoppers understand the collection and choose a product.",
    fix: "Describe what distinguishes the collection. Check custom description blocks manually.",
    shopify:
      "Review the collection description and ensure the template renders collection.description.",
    docsUrl: "https://help.shopify.com/en/manual/products/collections",
    check: ({ pageType, signals }) =>
      pageType !== "collection"
        ? null
        : !signals
          ? UNMEASURED
          : signals.collectionDescription
            ? undefined
            : "No nonempty collection description detected in common theme blocks.",
  }),
  {
    id: "shopify-policy-links",
    name: "Essential Store Policy Links (Privacy, Refund, Terms, Shipping)",
    category: "shopify",
    description:
      "Looks for internal links with common English policy names or paths. Does not verify page content, localization or legal compliance.",
    severity: "high",
    difficulty: "easy",
    whyItMatters: "Shoppers need to find how delivery, returns and privacy work before buying.",
    recommendation:
      "Publish and link Privacy Policy, Refund/Return Policy, Terms of Service, and Shipping Policy in your storefront footer.",
    fixSteps: [
      "Publish all 4 core policy pages and ensure they return HTTP 200.",
      "Add visible links to each policy in the global footer navigation.",
    ],
    shopifyFixSteps: [
      "Go to Shopify Admin → Settings → Policies and generate or customize Privacy, Refund, Terms of Service, and Shipping policies.",
      "Review the footer menu under Content → Menus and check links in a theme preview.",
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
        for (const link of page.links) {
          if (link.isInternal) {
            allUrlsAndLinks.add(
              `${new URL(link.resolvedUrl).pathname.toLowerCase()} ${link.text.toLowerCase()}`,
            );
          }
        }
      }
      const combined = Array.from(allUrlsAndLinks).join("\n");

      const policies: Array<{ key: string; label: string; pattern: RegExp }> = [
        { key: "privacy", label: "Privacy Policy", pattern: /\bprivacy\b/i },
        { key: "refund", label: "Refund / Return Policy", pattern: /\b(refunds?|returns?)\b/i },
        { key: "terms", label: "Terms of Service", pattern: /\b(terms|tos)\b/i },
        { key: "shipping", label: "Shipping Policy", pattern: /\bshipping\b/i },
      ];

      const evidence: EvidenceItem[] = [];
      let foundCount = 0;

      for (const pol of policies) {
        if (pol.pattern.test(combined)) {
          foundCount += 1;
        } else {
          evidence.push({
            url: ctx.finalUrl,
            detail: `No internal link recognized for ${pol.label}.`,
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
          status: ctx.pages.length ? "not_applicable" : "unknown",
          summary: "No product pages were sampled.",
          unknownReason: "Storefront crawl did not include any /products/* URLs.",
        };
      }

      const evidence: EvidenceItem[] = [];
      const textMap = new Map<string, string[]>();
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
        }
      }

      const passed = productPages.length - new Set(evidence.map((item) => item.url)).size;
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
      'Avoid hardcoded single-URL <img src="..."> tags for large theme imagery.',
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
          (i) =>
            !/\.svg$/i.test(new URL(i.resolvedUrl).pathname) &&
            !i.resolvedUrl.includes("pixel") &&
            (!i.width || Number(i.width) >= 300 || !!i.productMedia),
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

        if (missingOnPage > 0) {
          evidence.push({
            url: page.finalUrl,
            detail: `${missingOnPage} of ${candidateImgs.length} raster images lack a responsive srcset attribute.`,
            value: missingOnPage,
          });
        }
      }

      if (totalImages === 0) {
        return {
          status: "not_applicable",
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
            : `Some images (${totalImages - withSrcset}/${totalImages}) lack responsive srcset attributes.`,
        evidence,
      };
    },
  },
];
