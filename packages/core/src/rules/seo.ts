import type { EvidenceItem } from "@shopaudit/shared";
import type { AuditRule } from "./types.js";

export const seoRules: AuditRule[] = [
  {
    id: "seo-page-title",
    name: "Page Title Presence, Length & Uniqueness",
    category: "seo",
    description:
      "Checks that every crawled page has a unique <title> tag between 15 and 65 characters.",
    severity: "critical",
    difficulty: "easy",
    whyItMatters:
      "The <title> tag is one of the strongest on-page ranking signals and directly shapes your click-through rate in search results. Missing or duplicate titles confuse search engines and dilute keyword relevance.",
    recommendation:
      "Write a concise, descriptive, unique <title> (30–60 characters recommended) for every page, placing primary product or collection keywords near the front.",
    fixSteps: [
      "Audit every flagged URL and ensure it has a non-empty <title> tag.",
      "Keep titles between 15 and 65 characters so they are descriptive without truncating heavily in SERPs.",
      "Differentiate duplicate titles by including product variants, collection names, or brand terms.",
    ],
    shopifyFixSteps: [
      "In Shopify Admin, open Products, Collections, or Online Store → Pages.",
      "Scroll to 'Search engine listing' → Edit and customize the 'Page title' field.",
      "For homepage title, go to Online Store → Preferences → Title and meta description.",
    ],
    docsUrl: "https://developers.google.com/search/docs/appearance/title-link",
    evaluate(ctx) {
      if (ctx.pages.length === 0) {
        return {
          status: "unknown",
          summary: "No pages were crawled to evaluate page titles.",
          unknownReason: "Crawl returned zero HTML pages.",
        };
      }
      const evidence: EvidenceItem[] = [];
      const titleMap = new Map<string, string[]>();
      let passed = 0;

      for (const page of ctx.pages) {
        const t = page.title;
        if (!t) {
          evidence.push({ url: page.finalUrl, detail: "Missing <title> tag." });
          continue;
        }
        const norm = t.toLowerCase();
        titleMap.set(norm, [...(titleMap.get(norm) ?? []), page.finalUrl]);

        if (t.length < 15) {
          evidence.push({
            url: page.finalUrl,
            detail: `Title is too short (${t.length} chars): "${t}"`,
            value: t.length,
          });
        } else if (t.length > 70) {
          evidence.push({
            url: page.finalUrl,
            detail: `Title exceeds 70 chars (${t.length} chars) and may truncate in SERPs: "${t}"`,
            value: t.length,
          });
        } else {
          passed += 1;
        }
      }

      for (const [dupTitle, urls] of titleMap.entries()) {
        if (urls.length > 1) {
          for (const url of urls) {
            evidence.push({
              url,
              detail: `Duplicate title shared across ${urls.length} pages: "${dupTitle}"`,
            });
          }
          passed = Math.max(0, passed - urls.length);
        }
      }

      return {
        status: evidence.length === 0 ? "pass" : "fail",
        checkedCount: ctx.pages.length,
        passedCount: passed,
        failedCount: ctx.pages.length - passed,
        summary:
          evidence.length === 0
            ? `All ${ctx.pages.length} crawled pages have unique, well-sized <title> tags.`
            : `Found ${evidence.length} page title issue(s) across ${ctx.pages.length} crawled pages.`,
        evidence,
      };
    },
  },
  {
    id: "seo-meta-description",
    name: "Meta Description Presence & Quality",
    category: "seo",
    description:
      "Verifies that crawled pages include a unique <meta name=\"description\"> between 50 and 160 characters.",
    severity: "high",
    difficulty: "easy",
    whyItMatters:
      "Meta descriptions act as organic ad copy in search results. Missing or duplicate descriptions leave search engines to auto-generate snippets from random page fragments.",
    recommendation:
      "Add unique, action-oriented meta descriptions (120–155 characters) summarizing the product value proposition, shipping perks, or collection scope.",
    fixSteps: [
      "Add <meta name=\"description\" content=\"...\"> inside <head> on pages missing one.",
      "Expand thin descriptions (<50 chars) and trim overly long ones (>165 chars).",
      "Ensure each product and collection page has distinct copy.",
    ],
    shopifyFixSteps: [
      "Open each Product, Collection, or Page in Shopify Admin.",
      "Click 'Edit' under 'Search engine listing' and update the Meta description box.",
    ],
    docsUrl: "https://developers.google.com/search/docs/appearance/snippet",
    evaluate(ctx) {
      if (ctx.pages.length === 0) {
        return {
          status: "unknown",
          summary: "No pages were crawled.",
          unknownReason: "Crawl returned zero HTML pages.",
        };
      }
      const evidence: EvidenceItem[] = [];
      const descMap = new Map<string, string[]>();
      let passed = 0;

      for (const page of ctx.pages) {
        const desc = page.metaDescription;
        if (!desc) {
          evidence.push({ url: page.finalUrl, detail: "Missing <meta name=\"description\">." });
          continue;
        }
        const norm = desc.toLowerCase();
        descMap.set(norm, [...(descMap.get(norm) ?? []), page.finalUrl]);
        if (desc.length < 50) {
          evidence.push({
            url: page.finalUrl,
            detail: `Meta description is very short (${desc.length} chars).`,
            value: desc.length,
          });
        } else if (desc.length > 165) {
          evidence.push({
            url: page.finalUrl,
            detail: `Meta description is long (${desc.length} chars) and likely to truncate.`,
            value: desc.length,
          });
        } else {
          passed += 1;
        }
      }

      for (const [, urls] of descMap.entries()) {
        if (urls.length > 1) {
          for (const url of urls) {
            evidence.push({
              url,
              detail: `Duplicate meta description shared across ${urls.length} crawled pages.`,
            });
          }
          passed = Math.max(0, passed - urls.length);
        }
      }

      return {
        status: evidence.length === 0 ? "pass" : "fail",
        checkedCount: ctx.pages.length,
        passedCount: passed,
        failedCount: ctx.pages.length - passed,
        summary:
          evidence.length === 0
            ? `All ${ctx.pages.length} pages have unique, well-sized meta descriptions.`
            : `Detected ${evidence.length} meta description issue(s) across ${ctx.pages.length} pages.`,
        evidence,
      };
    },
  },
  {
    id: "seo-heading-hierarchy",
    name: "Heading Hierarchy (Single H1 & Sequential Levels)",
    category: "seo",
    description:
      "Checks that each page has exactly one non-empty <h1> and does not skip heading levels (e.g. H1 to H3).",
    severity: "medium",
    difficulty: "moderate",
    whyItMatters:
      "Clear heading structure helps search crawlers understand page topical hierarchy and enables screen-reader users to navigate sections predictably.",
    recommendation:
      "Use a single <h1> for the primary page or product title, and nest <h2>, <h3>, <h4> sequentially without skipping levels for visual styling.",
    fixSteps: [
      "Ensure the logo or announcement bar uses <a> or <span> rather than <h1>.",
      "Render the main hero or product title in a single <h1> element.",
      "Replace skipped heading levels (like <h3> directly under <h1>) with sequential levels and CSS classes for font size.",
    ],
    shopifyFixSteps: [
      "Inspect your Shopify theme's header.liquid section so the store logo is not wrapped in an <h1> on inner pages.",
      "Check main-product.liquid and main-collection-banner.liquid to verify one <h1> is rendered per template.",
    ],
    docsUrl: "https://www.w3.org/WAI/tutorials/page-structure/headings/",
    evaluate(ctx) {
      if (ctx.pages.length === 0) {
        return {
          status: "unknown",
          summary: "No pages were crawled.",
          unknownReason: "Crawl returned zero HTML pages.",
        };
      }
      const evidence: EvidenceItem[] = [];
      let passed = 0;

      for (const page of ctx.pages) {
        const h1s = page.headings.filter((h) => h.level === 1 && h.text.length > 0);
        let pageOk = true;
        if (h1s.length === 0) {
          pageOk = false;
          evidence.push({ url: page.finalUrl, detail: "Missing non-empty <h1> heading." });
        } else if (h1s.length > 1) {
          pageOk = false;
          evidence.push({
            url: page.finalUrl,
            detail: `Multiple <h1> headings found (${h1s.length}).`,
            value: h1s.length,
          });
        }

        for (let i = 1; i < page.headings.length; i += 1) {
          const prev = page.headings[i - 1];
          const cur = page.headings[i];
          if (cur.level - prev.level > 1) {
            pageOk = false;
            evidence.push({
              url: page.finalUrl,
              detail: `Skipped heading level from <h${prev.level}> to <h${cur.level}> ("${cur.text.slice(0, 40)}").`,
            });
            break;
          }
        }
        if (pageOk) passed += 1;
      }

      return {
        status: evidence.length === 0 ? "pass" : "fail",
        checkedCount: ctx.pages.length,
        passedCount: passed,
        failedCount: ctx.pages.length - passed,
        summary:
          evidence.length === 0
            ? `All ${ctx.pages.length} pages have a single H1 and sequential heading levels.`
            : `Found ${evidence.length} heading structure issue(s) across ${ctx.pages.length} pages.`,
        evidence,
      };
    },
  },
  {
    id: "seo-canonical-url",
    name: "Canonical URL Validation",
    category: "seo",
    description:
      "Checks that every crawled page declares an absolute <link rel=\"canonical\"> URL on the store's domain.",
    severity: "high",
    difficulty: "moderate",
    whyItMatters:
      "Shopify stores frequently generate multiple URLs for the same product (e.g. /collections/all/products/item and /products/item, or filter query parameters). Valid canonical tags consolidate ranking equity.",
    recommendation:
      "Include an absolute HTTPS <link rel=\"canonical\"> pointing to the preferred URL on your primary domain.",
    fixSteps: [
      "Verify <link rel=\"canonical\" href=\"...\"> exists in <head> on every indexable template.",
      "Ensure the href is an absolute URL (https://...) matching your primary canonical domain.",
    ],
    shopifyFixSteps: [
      "Verify your theme.liquid includes <link rel=\"canonical\" href=\"{{ canonical_url }}\"> inside <head>.",
      "Check Online Store → Domains to ensure a single primary domain redirects all secondary domains.",
    ],
    docsUrl: "https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls",
    evaluate(ctx) {
      if (ctx.pages.length === 0) {
        return {
          status: "unknown",
          summary: "No pages were crawled.",
          unknownReason: "Crawl returned zero HTML pages.",
        };
      }
      const evidence: EvidenceItem[] = [];
      let passed = 0;
      const storeHost = new URL(ctx.finalUrl).hostname.replace(/^www\./, "");

      for (const page of ctx.pages) {
        if (!page.canonical) {
          evidence.push({ url: page.finalUrl, detail: "Missing <link rel=\"canonical\"> tag." });
          continue;
        }
        try {
          const parsed = new URL(page.canonical);
          if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
            evidence.push({
              url: page.finalUrl,
              detail: `Invalid canonical protocol: ${page.canonical}`,
            });
            continue;
          }
          const canonHost = parsed.hostname.replace(/^www\./, "");
          if (canonHost !== storeHost) {
            evidence.push({
              url: page.finalUrl,
              detail: `Canonical points to external host (${parsed.hostname}): ${page.canonical}`,
            });
            continue;
          }
          passed += 1;
        } catch {
          evidence.push({
            url: page.finalUrl,
            detail: `Canonical URL is relative or malformed: "${page.canonical}"`,
          });
        }
      }

      return {
        status: evidence.length === 0 ? "pass" : "fail",
        checkedCount: ctx.pages.length,
        passedCount: passed,
        failedCount: ctx.pages.length - passed,
        summary:
          evidence.length === 0
            ? `All ${ctx.pages.length} pages specify valid absolute canonical URLs.`
            : `Found ${evidence.length} canonical URL issue(s).`,
        evidence,
      };
    },
  },
  {
    id: "seo-robots-sitemap",
    name: "Robots.txt & XML Sitemap Availability",
    category: "seo",
    description:
      "Verifies that /robots.txt and an XML sitemap (/sitemap.xml) are reachable and contain discoverable URLs.",
    severity: "high",
    difficulty: "easy",
    whyItMatters:
      "Search engines rely on robots.txt for crawl directives and sitemap.xml to discover new products, collections, and pages promptly.",
    recommendation:
      "Ensure /robots.txt returns HTTP 200, references your sitemap URL, and /sitemap.xml resolves to valid product/collection/page sitemaps.",
    fixSteps: [
      "Verify /robots.txt is accessible (HTTP 200) and includes a Sitemap: directive.",
      "Verify /sitemap.xml returns valid XML with product and collection URLs.",
    ],
    shopifyFixSteps: [
      "Shopify generates /robots.txt and /sitemap.xml automatically. If customized via robots.txt.liquid, ensure the Sitemap line is preserved.",
      "Submit your sitemap.xml URL inside Google Search Console.",
    ],
    docsUrl: "https://developers.google.com/search/docs/crawling-indexing/sitemaps/overview",
    evaluate(ctx) {
      const evidence: EvidenceItem[] = [];
      if (!ctx.robots.found) {
        evidence.push({
          url: `${ctx.origin}/robots.txt`,
          detail: "robots.txt was not found or returned a non-2xx status.",
        });
      }
      if (!ctx.sitemap.found || ctx.sitemap.urls.length === 0) {
        evidence.push({
          url: `${ctx.origin}/sitemap.xml`,
          detail: ctx.sitemap.found
            ? "Sitemap was reachable but contained 0 URLs."
            : "XML sitemap could not be fetched or parsed.",
        });
      }
      if (ctx.robots.found && ctx.robots.sitemaps.length === 0) {
        evidence.push({
          url: `${ctx.origin}/robots.txt`,
          detail: "robots.txt does not declare a Sitemap: directive.",
        });
      }

      return {
        status: evidence.length === 0 ? "pass" : "fail",
        checkedCount: 2,
        passedCount: Math.max(0, 2 - Math.min(2, evidence.length)),
        failedCount: Math.min(2, evidence.length),
        summary:
          evidence.length === 0
            ? `robots.txt and XML sitemap verified (${ctx.sitemap.urls.length} URLs sampled).`
            : `Robots/sitemap configuration has ${evidence.length} issue(s).`,
        evidence,
      };
    },
  },
  {
    id: "seo-indexability",
    name: "Storefront Indexability (No Accidental Noindex / Disallow)",
    category: "seo",
    description:
      "Checks that key storefront pages are not blocked by meta robots 'noindex', X-Robots-Tag headers, or robots.txt.",
    severity: "critical",
    difficulty: "easy",
    whyItMatters:
      "An accidental noindex directive or staging Disallow: / rule will de-index your entire store from Google Search and eliminate organic traffic.",
    recommendation:
      "Ensure live storefronts allow crawling in robots.txt and only apply noindex to internal utility pages (like search or filtered facets), never core home, product, or collection pages.",
    fixSteps: [
      "Inspect <meta name=\"robots\"> and X-Robots-Tag headers on flagged URLs and remove 'noindex'.",
      "Check robots.txt for overly broad Disallow: / rules.",
    ],
    shopifyFixSteps: [
      "Remove any leftover staging password protection (Online Store → Preferences → Restrict access).",
      "Inspect theme.liquid for conditional {% if template contains ... %} noindex tags.",
    ],
    docsUrl: "https://developers.google.com/search/docs/crawling-indexing/block-indexing",
    evaluate(ctx) {
      const evidence: EvidenceItem[] = [];
      if (!ctx.crawlSummary.robotsTxtAllowsCrawl) {
        evidence.push({
          url: `${ctx.origin}/robots.txt`,
          detail: "robots.txt disallows crawling the storefront root.",
        });
      }

      let passed = 0;
      for (const page of ctx.pages) {
        const meta = (page.robotsMeta ?? "").toLowerCase();
        const xRobots = (page.headers["x-robots-tag"] ?? "").toLowerCase();
        if (meta.includes("noindex") || xRobots.includes("noindex")) {
          evidence.push({
            url: page.finalUrl,
            detail: `Page contains noindex directive (meta="${page.robotsMeta ?? ""}", x-robots-tag="${page.headers["x-robots-tag"] ?? ""}").`,
          });
        } else {
          passed += 1;
        }
      }

      const checked = Math.max(1, ctx.pages.length);
      return {
        status: evidence.length === 0 ? "pass" : "fail",
        checkedCount: checked,
        passedCount: evidence.length === 0 ? checked : passed,
        failedCount: evidence.length,
        summary:
          evidence.length === 0
            ? `All ${ctx.pages.length} crawled pages are indexable.`
            : `Detected ${evidence.length} indexability blocker(s).`,
        evidence,
      };
    },
  },
  {
    id: "seo-open-graph",
    name: "Open Graph Social Metadata",
    category: "seo",
    description:
      "Checks that pages provide core Open Graph tags (og:title, og:description, og:image, og:type) for rich link previews.",
    severity: "low",
    difficulty: "easy",
    whyItMatters:
      "When shoppers or creators share product links on iMessage, WhatsApp, Facebook, X, or Slack, Open Graph tags control the preview image, title, and description.",
    recommendation:
      "Include og:title, og:description, og:image, and og:type on homepage, product, and collection templates.",
    fixSteps: [
      "Add missing og:title, og:description, og:image, and og:type <meta property=\"...\"> tags in <head>.",
      "Use a high-resolution og:image (at least 1200×630 px).",
    ],
    shopifyFixSteps: [
      "Check snippets/meta-tags.liquid (or social-meta-tags.liquid) in your theme and ensure it is rendered inside theme.liquid.",
      "Set a fallback social sharing image in Online Store → Preferences → Social sharing image.",
    ],
    docsUrl: "https://ogp.me/",
    evaluate(ctx) {
      if (ctx.pages.length === 0) {
        return {
          status: "unknown",
          summary: "No pages were crawled.",
          unknownReason: "Crawl returned zero HTML pages.",
        };
      }
      const required = ["og:title", "og:description", "og:image", "og:type"];
      const evidence: EvidenceItem[] = [];
      let passed = 0;

      for (const page of ctx.pages) {
        const missing = required.filter((k) => !page.openGraph[k]);
        if (missing.length > 0) {
          evidence.push({
            url: page.finalUrl,
            detail: `Missing Open Graph tag(s): ${missing.join(", ")}`,
          });
        } else {
          passed += 1;
        }
      }

      return {
        status: evidence.length === 0 ? "pass" : "fail",
        checkedCount: ctx.pages.length,
        passedCount: passed,
        failedCount: ctx.pages.length - passed,
        summary:
          evidence.length === 0
            ? `All ${ctx.pages.length} crawled pages include core Open Graph tags.`
            : `${ctx.pages.length - passed} of ${ctx.pages.length} pages are missing Open Graph tags.`,
        evidence,
      };
    },
  },
  {
    id: "seo-broken-internal-links",
    name: "Broken Internal Links",
    category: "seo",
    description:
      "Samples internal storefront links discovered during crawling and verifies they do not return HTTP 4xx/5xx errors.",
    severity: "high",
    difficulty: "easy",
    whyItMatters:
      "Broken internal links waste crawl budget, break shopper navigation, and cause visitors to bounce from deleted products or renamed collections.",
    recommendation:
      "Update or remove broken internal links, or configure 301 URL redirects in Shopify when retiring products or collections.",
    fixSteps: [
      "Review each flagged link and its source page.",
      "Either update the href to the active page or create a permanent 301 redirect.",
    ],
    shopifyFixSteps: [
      "Go to Online Store → Navigation → View URL Redirects to create 301 redirects for discontinued products.",
      "Update menu items under Online Store → Navigation.",
    ],
    docsUrl: "https://help.shopify.com/en/manual/online-store/menus-and-links/url-redirect",
    evaluate(ctx) {
      if (ctx.internalLinkChecks.length === 0) {
        return {
          status: "unknown",
          summary: "No additional internal links were sampled beyond crawled pages.",
          unknownReason: "Zero external-to-crawled-set internal links discovered.",
        };
      }
      const evidence: EvidenceItem[] = [];
      let passed = 0;

      for (const check of ctx.internalLinkChecks) {
        if (check.status === null || check.status >= 400) {
          evidence.push({
            url: check.sourcePageUrl,
            detail: `Link to ${check.url} failed (${check.status !== null ? `HTTP ${check.status}` : check.error ?? "request error"}).`,
            value: check.status ?? "error",
          });
        } else {
          passed += 1;
        }
      }

      return {
        status: evidence.length === 0 ? "pass" : "fail",
        checkedCount: ctx.internalLinkChecks.length,
        passedCount: passed,
        failedCount: evidence.length,
        summary:
          evidence.length === 0
            ? `All ${ctx.internalLinkChecks.length} sampled internal links resolved cleanly (<400).`
            : `Found ${evidence.length} broken internal link(s) out of ${ctx.internalLinkChecks.length} sampled.`,
        evidence,
      };
    },
  },
];
