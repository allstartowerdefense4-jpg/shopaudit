import type { ParsedPage } from "../crawl/types.js";
import type { AuditRule, RuleEvaluation } from "./types.js";

export function htmlPages(pages: ParsedPage[]): ParsedPage[] {
  return pages.filter((page) => {
    const contentType = page.headers["content-type"]?.toLowerCase();
    return (
      page.statusCode >= 200 &&
      page.statusCode < 300 &&
      page.htmlBytes > 0 &&
      (!contentType || /(?:text\/html|application\/xhtml\+xml)\b/.test(contentType))
    );
  });
}

function checkPages(
  pages: ParsedPage[],
  label: string,
  unknownReason: string,
  check: (page: ParsedPage) => string | undefined,
): RuleEvaluation {
  if (pages.length === 0) {
    return { status: "unknown", summary: `${label} could not be evaluated.`, unknownReason };
  }
  const evidence = pages.flatMap((page) => {
    const detail = check(page);
    return detail === undefined ? [] : [{ url: page.finalUrl, detail }];
  });
  return {
    status: evidence.length ? "fail" : "pass",
    summary: `${label}: ${pages.length - evidence.length} of ${pages.length} sampled page(s) passed.`,
    checkedCount: pages.length,
    passedCount: pages.length - evidence.length,
    failedCount: evidence.length,
    evidence,
  };
}

export const twitterCardsRule: AuditRule = {
  id: "seo-twitter-cards",
  name: "X (Twitter) Share Card Metadata",
  category: "seo",
  severity: "low",
  difficulty: "easy",
  description: "Checks for a supported explicit card type or Open Graph fallback in sampled HTML.",
  whyItMatters: "Share metadata gives storefront links a recognizable preview on X.",
  recommendation:
    "Use a summary card and provide a title and description or equivalent Open Graph tags.",
  fixSteps: [
    'Add twitter:card with "summary" or "summary_large_image" to the document head.',
    "Provide twitter:title and twitter:description, or og:title and og:description.",
    "Use a representative share image to improve the preview.",
  ],
  shopifyFixSteps: [
    "Review the social metadata snippet in your theme and the social sharing image in Shopify.",
  ],
  docsUrl: "https://developer.x.com/en/docs/x-for-websites/cards/overview/markup",
  evaluate(ctx) {
    return checkPages(
      htmlPages(ctx.pages),
      "X card metadata",
      "No successful HTML responses.",
      (page) => {
        const tags = page.twitterCard;
        const card = tags["twitter:card"]?.toLowerCase();
        const og = page.openGraph;
        const title = tags["twitter:title"] || og["og:title"];

        if (!card) {
          return og["og:type"] && og["og:title"] && og["og:description"]
            ? undefined
            : "No explicit twitter:card or complete Open Graph summary fallback (type, title, description).";
        }
        if (card === "summary" || card === "summary_large_image") {
          if (!title) return "Summary card lacks a title and Open Graph title fallback.";
          if (card === "summary_large_image" && !(tags["twitter:image"] || og["og:image"])) {
            return "Large-image card does not declare a share image.";
          }
          return undefined;
        }
        if (card === "player") {
          return title &&
            tags["twitter:player"] &&
            tags["twitter:player:width"] &&
            tags["twitter:player:height"]
            ? undefined
            : "Player card is missing its title, player URL, or player dimensions.";
        }
        if (card === "app") {
          return ["iphone", "ipad", "googleplay"].some(
            (platform) => tags[`twitter:app:id:${platform}`],
          )
            ? undefined
            : "App card does not declare an app ID.";
        }
        return "Unsupported twitter:card type.";
      },
    );
  },
};

export const faviconRule: AuditRule = {
  id: "shopify-favicon",
  name: "Storefront Favicon Declaration",
  category: "shopify",
  severity: "low",
  difficulty: "easy",
  description:
    "Checks for a usable icon link declaration on the first successfully retrieved storefront page.",
  whyItMatters:
    "A favicon makes your storefront easier to recognize in browser tabs and bookmarks.",
  recommendation: "Set a square favicon in your Shopify theme settings.",
  fixSteps: ['Add a <link rel="icon" href="..."> inside the document head.'],
  shopifyFixSteps: ["Open Online Store > Themes > Customize and find Favicon in Theme settings."],
  docsUrl: "https://help.shopify.com/en/manual/online-store/themes/theme-structure/theme-settings",
  evaluate(ctx) {
    return checkPages(
      htmlPages(ctx.pages).slice(0, 1),
      "Favicon declaration",
      "No successful HTML responses.",
      (page) => {
        const valid = page.favicons.some((href) => {
          if (/^data:image\/[a-z0-9+.-]+(?:;[^,]*)?,.+$/i.test(href)) return true;
          if (!href || href.startsWith("#")) return false;
          try {
            const target = new URL(href, page.finalUrl);
            return /^https?:$/.test(target.protocol) && !target.username && !target.password;
          } catch {
            return false;
          }
        });
        if (!valid)
          return 'No valid <link rel="icon"> or shortcut icon declaration in the head; implicit /favicon.ico was not checked.';
      },
    );
  },
};

export const hreflangRule: AuditRule = {
  id: "shopify-hreflang-validation",
  name: "Shopify Markets Hreflang Markup",
  category: "shopify",
  severity: "medium",
  difficulty: "easy",
  description:
    "Validates declared HTML hreflang locale syntax, absolute URLs, and conflicting destinations.",
  whyItMatters:
    "Clear alternate locale declarations help search engines associate the right storefront with each audience.",
  recommendation:
    "Use valid language codes and absolute storefront URLs for language and market alternates.",
  fixSteps: [
    "Use language codes such as en, en-CA or zh-Hant, and x-default for the fallback.",
    "Give each locale one absolute HTTP(S) destination. Verify self-references and return links separately.",
  ],
  shopifyFixSteps: [
    "Review locale domains and languages in Shopify Markets, then inspect duplicate theme tags.",
  ],
  docsUrl: "https://developers.google.com/search/docs/specialty/international/localized-versions",
  evaluate(ctx) {
    const pages = htmlPages(ctx.pages).filter((page) => page.hreflangAlternates.length > 0);
    return checkPages(
      pages,
      "Hreflang markup",
      "No HTML hreflang declarations found; localized markets may not apply.",
      (page) => {
        const byLocale = new Map<string, string>();
        const faults = new Set<string>();
        for (const { locale, href } of page.hreflangAlternates) {
          const normalized = locale.toLowerCase();
          if (
            !/^(?:[a-z]{2}(?:-[a-z]{4})?(?:-[a-z]{2})?|x-default)$/i.test(locale) ||
            /-(?:eu|uk|un)$/i.test(locale)
          ) {
            faults.add("invalid locale code");
            continue;
          }
          let url: URL;
          try {
            url = new URL(href);
            if (!/^https?:\/\//i.test(href) || url.username || url.password || url.hash)
              throw new Error();
          } catch {
            faults.add("alternate URL is not an absolute HTTP(S) page URL");
            continue;
          }
          const previous = byLocale.get(normalized);
          if (previous && previous !== url.href)
            faults.add(`conflicting destinations for ${normalized}`);
          byLocale.set(normalized, url.href);
        }
        return faults.size
          ? `Hreflang issue(s): ${Array.from(faults).slice(0, 4).join("; ")}.`
          : undefined;
      },
    );
  },
};

const HTML_BUDGET_BYTES = 250 * 1024;

export const htmlPayloadRule: AuditRule = {
  id: "perf-html-payload-size",
  docsUrl: "https://web.dev/articles/critical-rendering-path/optimizing-critical-rendering-path",
  name: "HTML Payload Size",
  category: "performance",
  severity: "medium",
  difficulty: "easy",
  description:
    "Flags sampled HTML bodies over a 250 KiB initial-document budget. This is decoded response size, not network transfer size.",
  whyItMatters:
    "Large HTML bodies can increase download and parsing time, especially on mobile devices.",
  recommendation: "Trim unused sections, oversized inline data, and repeated theme markup.",
  fixSteps: [
    "Reduce initial product grid size and remove unnecessary hidden markup.",
    "Audit large inline JSON, scripts, and styles injected into the initial HTML.",
  ],
  shopifyFixSteps: [
    "Review repeated sections and disable app embeds that inflate the initial theme HTML.",
  ],
  evaluate(ctx) {
    return checkPages(
      htmlPages(ctx.pages),
      "HTML payload budget (250 KiB)",
      "No measured successful HTML bodies.",
      (page) =>
        page.htmlBytes > HTML_BUDGET_BYTES
          ? `Captured HTML: ${page.htmlBytes.toLocaleString("en-US")} bytes; budget: 256,000 bytes (250 KiB).`
          : undefined,
    );
  },
};
