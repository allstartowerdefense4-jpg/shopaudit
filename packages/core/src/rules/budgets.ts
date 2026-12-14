import { pageRule, UNMEASURED } from "./pageRule.js";

const perf = {
  category: "performance",
  severity: "medium",
  assessment: "heuristic",
  difficulty: "moderate",
} as const;
const image = {
  ...perf,
  selector: "img",
  docsUrl: "https://shopify.dev/docs/api/liquid/filters/image_tag",
};
const scripts = {
  ...perf,
  selector: "script[src]",
  docsUrl: "https://web.dev/articles/efficiently-load-third-party-javascript",
};
const mib = 1024 * 1024;

export const budgetRules = [
  pageRule({
    ...image,
    id: "perf-image-dimensions",
    name: "Intrinsic image dimensions",
    assessment: "recommendation",
    description:
      "Checks every sampled raster image for positive width and height attributes, including early images. CSS sizing is not measured.",
    whyItMatters: "Reserving space can prevent controls from moving while photographs load.",
    fix: "Set intrinsic width and height matching the image ratio, or verify an equivalent CSS aspect-ratio.",
    shopify:
      "Prefer image_tag with image_url in product cards and hero sections to emit dimensions.",
    docsUrl: "https://web.dev/articles/optimize-cls",
    check: ({ images }) => {
      const raster = images.filter(
        (i) => !new URL(i.resolvedUrl).pathname.toLowerCase().endsWith(".svg"),
      );
      if (!raster.length) return null;
      const missing = raster.filter(
        (i) => ![i.width, i.height].every((v) => v && /^\d+$/.test(v) && Number(v) > 0),
      );
      if (missing.length)
        return `${missing.length} of ${raster.length} image(s) lack positive width and height attributes.`;
    },
  }),
  pageRule({
    ...image,
    id: "perf-priority-image-lazy",
    name: "Lazy loading on priority images",
    assessment: "confirmed",
    description:
      "Checks for explicit fetchpriority=high and loading=lazy on the same image; does not infer the LCP element from page order.",
    whyItMatters:
      "An important hero can start downloading late even when the browser is asked to prioritize it.",
    fix: "Verify the hero in a browser trace. Avoid lazy loading the actual hero and remove high priority from deferred images.",
    shopify:
      "Set loading: 'eager' on the above-the-fold hero in image_tag, not on every product tile.",
    docsUrl: "https://web.dev/articles/optimize-lcp",
    check: ({ images }) => {
      const priority = images.filter((i) => i.highPriority);
      if (!priority.length) return null;
      const lazy = priority.filter((i) => i.loading === "lazy");
      if (lazy.length) return `${lazy.length} high-priority image(s) are also declared lazy.`;
    },
  }),
  pageRule({
    ...image,
    id: "perf-responsive-sizes",
    name: "Image slot-size hints",
    severity: "low",
    description:
      "Looks for width-descriptor srcsets without a sizes hint. A full-width default may be appropriate for banners.",
    whyItMatters:
      "An incorrect slot width can cause a small product tile to download a full-size image.",
    fix: "Match sizes to the image's actual width at each layout breakpoint.",
    shopify: "Supply a sizes value alongside widths in the product grid's image_tag.",
    check: ({ images }) => {
      const candidates = images.filter((i) => i.srcset && /\s\d+w(?:\s*,|\s*$)/.test(i.srcset));
      if (!candidates.length) return null;
      const absent = candidates.filter((i) => !i.sizes);
      if (absent.length)
        return `${absent.length} image(s) with width candidates lack a sizes hint. Check actual slot width.`;
    },
  }),
  pageRule({
    ...scripts,
    id: "perf-script-count",
    name: "External script budget",
    description:
      "Counts distinct resolved script URLs in source HTML against a review budget of 20, not measured execution time.",
    whyItMatters:
      "Many separate scripts can increase request overhead, compilation and main-thread work.",
    fix: "Prioritize essential scripts and profile optional app widgets before removing them.",
    shopify: "Compare enabled app embeds with the scripts loaded by the affected template.",
    check: ({ scripts }) => {
      const count = new Set(scripts.map((s) => s.resolvedUrl).filter(Boolean)).size;
      if (!count) return null;
      if (count > 20)
        return `${count} distinct external script URLs exceed the 20-script review budget.`;
    },
  }),
  pageRule({
    ...scripts,
    id: "perf-duplicate-scripts",
    name: "Repeated classic scripts",
    severity: "low",
    description:
      "Looks for repeated identical non-module script URLs. This is not a claim that bytes transferred twice.",
    whyItMatters:
      "Repeated initialization may duplicate event handlers and slow interactions even if a response is cached.",
    fix: "Check for deliberate repeated initialization before consolidating duplicate includes.",
    shopify:
      "Look for overlapping app embeds and hard-coded script tags in theme.liquid or recurring sections.",
    check: ({ scripts }) => {
      const urls = scripts
        .filter((s) => s.resolvedUrl && s.type !== "module")
        .map((s) => s.resolvedUrl);
      if (urls.length < 2) return null;
      const duplicates = urls.length - new Set(urls).size;
      if (duplicates)
        return `${duplicates} extra classic script inclusion(s) share a resolved URL.`;
    },
  }),
  pageRule({
    ...perf,
    id: "perf-font-preload",
    name: "Font preloads and CORS mode",
    assessment: "recommendation",
    severity: "low",
    difficulty: "easy",
    description:
      "Checks font preload links for a compatible anonymous crossorigin declaration, including same-origin fonts.",
    whyItMatters: "A mismatched preload mode can lead to a second font request.",
    fix: "Use rel=preload as=font and crossorigin for essential fonts. Check the network trace for reuse.",
    shopify:
      "Review the font preload links generated by the typography settings in the theme layout.",
    docsUrl: "https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Attributes/rel/preload",
    selector: 'link[rel~="preload"][as="font"]',
    check: ({ signals: s }) =>
      !s
        ? UNMEASURED
        : !s.fontPreloads
          ? null
          : s.badFontPreloads
            ? `${s.badFontPreloads} of ${s.fontPreloads} font preload(s) lack anonymous crossorigin mode.`
            : undefined,
  }),
  pageRule({
    ...perf,
    id: "perf-html-compression",
    name: "HTML response compression",
    assessment: "recommendation",
    description:
      "Checks Content-Encoding for sampled HTML responses over 16 KiB; applies only to this request, not all storefront clients.",
    whyItMatters:
      "Compressing larger text responses reduces the bytes mobile shoppers need to download.",
    fix: "Verify that the CDN negotiates a compressed representation when the browser requests it.",
    shopify:
      "Shopify manages its CDN. Check any custom reverse proxy or headless storefront first.",
    docsUrl: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Encoding",
    check: ({ headers, htmlBytes }) => {
      if (htmlBytes <= 16 * 1024) return null;
      const coding = headers["content-encoding"]?.trim().toLowerCase();
      if (!coding || coding === "identity")
        return `No compression indicated for ${Math.ceil(htmlBytes / 1024)} KiB of decoded HTML.`;
    },
  }),
  pageRule({
    ...perf,
    id: "perf-html-cache-policy",
    name: "Explicit HTML cache policy",
    severity: "low",
    assessment: "recommendation",
    description:
      "Reports HTML without Cache-Control or Expires. Private, revalidated or non-cacheable responses are valid.",
    whyItMatters:
      "Explicit freshness rules help browsers and proxies handle changing storefront content predictably.",
    fix: "Choose a policy appropriate to personalization. Never share-cache cart or customer information.",
    shopify:
      "Review custom hosting or proxy settings. Leave personalized Shopify responses private.",
    docsUrl: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cache-Control",
    check: ({ headers }) => {
      if (!headers["cache-control"]?.trim() && !headers.expires?.trim())
        return "No explicit Cache-Control or Expires header observed on the HTML response.";
    },
  }),
  pageRule({
    ...perf,
    id: "perf-dom-size",
    name: "Initial document size in elements",
    description:
      "Counts elements in parsed HTML against a local 1,500-element review budget. JavaScript additions are not included.",
    whyItMatters:
      "Large element trees can increase memory use, styling work and interaction delays.",
    fix: "Simplify deeply repeated markup and paginate lengthy product grids. Profile actual rendering before changing the design.",
    shopify:
      "Review product counts per collection page and repeated hidden mobile/desktop sections.",
    docsUrl: "https://web.dev/articles/dom-size-and-interactivity",
    check: ({ signals: s }) =>
      !s
        ? UNMEASURED
        : s.elementCount > 1500
          ? `${s.elementCount} initial elements exceed the 1,500-element review budget.`
          : undefined,
  }),
  pageRule({
    ...perf,
    id: "perf-page-transfer",
    name: "Measured page transfer budget",
    description:
      "Compares observed browser response transfers to a 2 MiB review budget. Partial data can show an overrun, never a pass.",
    whyItMatters: "A heavy page can consume mobile data and take longer to finish loading.",
    fix: "Inspect the largest measured resource groups, then retest under similar network and cache conditions.",
    shopify:
      "Review heavyweight app embeds, gallery images and autoplay video in the measured template.",
    docsUrl:
      "https://developer.mozilla.org/en-US/docs/Web/API/PerformanceResourceTiming/transferSize",
    check: (page, ctx) => {
      if (!ctx.playwright.used) return UNMEASURED;
      const totals = ctx.playwright.metrics.find((m) => m.url === page.finalUrl)?.resourceTotals;
      if (!totals || totals.measuredTransferBytes === null || !totals.measuredRequests)
        return UNMEASURED;
      if (totals.measuredTransferBytes > 2 * mib)
        return `At least ${(totals.measuredTransferBytes / mib).toFixed(2)} MiB transferred across ${totals.measuredRequests} measured request(s), over the 2 MiB budget.`;
      return totals.measuredRequests === totals.observedRequests ? undefined : UNMEASURED;
    },
  }),
];
