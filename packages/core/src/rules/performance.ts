import type { EvidenceItem } from "@shopaudit/shared";
import type { AuditRule } from "./types.js";

export const performanceRules: AuditRule[] = [
  {
    id: "perf-image-optimization",
    name: "Image File Size & Modern Format Usage",
    category: "performance",
    description:
      "Samples storefront images to detect oversized payloads (>300 KB) or unoptimized legacy formats (JPEG/PNG/GIF over 120 KB).",
    severity: "high",
    difficulty: "moderate",
    whyItMatters:
      "Images typically account for 50–75% of total storefront page weight. Heavy images delay Largest Contentful Paint (LCP) and increase bounce rates on mobile connections.",
    recommendation:
      "Serve responsive WebP or AVIF images sized appropriately for the container and compress large hero/product assets under 200–300 KB.",
    fixSteps: [
      "Compress oversized product and banner images before uploading.",
      "Serve WebP or AVIF when supported by the visitor's browser.",
      "Avoid loading multi-megabyte full-resolution originals in product cards.",
    ],
    shopifyFixSteps: [
      "Use Liquid's {{ image | image_url: width: 1200 | image_tag }} filter instead of raw asset URLs — Shopify CDN automatically negotiates WebP/AVIF.",
      "Upload source images under 2048×2048 px rather than 4000+ px raw camera exports.",
    ],
    docsUrl: "https://web.dev/articles/choose-the-right-image-format",
    evaluate(ctx) {
      const validSamples = ctx.imageAssetChecks.filter(
        (c) => c.status !== null && c.status < 400 && c.byteLength !== null,
      );
      if (validSamples.length === 0) {
        return {
          status: "unknown",
          summary: "Could not measure image byte sizes via HEAD requests.",
          unknownReason: "No sampled images returned Content-Length headers.",
        };
      }

      const evidence: EvidenceItem[] = [];
      let passed = 0;

      for (const img of validSamples) {
        const bytes = img.byteLength ?? 0;
        const kb = Math.round(bytes / 1024);
        const ct = (img.contentType ?? "").toLowerCase();
        const isModern = ct.includes("webp") || ct.includes("avif") || ct.includes("svg");

        if (bytes > 300 * 1024) {
          evidence.push({
            url: img.pageUrl,
            element: img.url,
            detail: `Oversized image (${kb} KB, ${ct || "unknown type"}) exceeds 300 KB threshold.`,
            value: kb,
          });
        } else if (!isModern && bytes > 120 * 1024) {
          evidence.push({
            url: img.pageUrl,
            element: img.url,
            detail: `Legacy format image (${ct || "unknown"}, ${kb} KB) > 120 KB; WebP/AVIF recommended.`,
            value: kb,
          });
        } else {
          passed += 1;
        }
      }

      return {
        status: evidence.length === 0 ? "pass" : "fail",
        checkedCount: validSamples.length,
        passedCount: passed,
        failedCount: evidence.length,
        summary:
          evidence.length === 0
            ? `All ${validSamples.length} sampled images are well-sized or in modern formats.`
            : `${evidence.length} of ${validSamples.length} sampled images are oversized or in legacy formats.`,
        evidence,
      };
    },
  },
  {
    id: "perf-image-lazy-loading",
    name: "Image Lazy Loading & Explicit Dimensions",
    category: "performance",
    description:
      "Checks below-the-fold images for loading=\"lazy\" and all images for explicit width/height attributes to reduce CLS.",
    severity: "medium",
    difficulty: "easy",
    whyItMatters:
      "Eagerly downloading every product thumbnail off-screen wastes bandwidth and delays above-the-fold rendering, while missing width/height causes layout shifts.",
    recommendation:
      "Add loading=\"lazy\" to below-the-fold images (keep hero/LCP images eager) and always specify intrinsic width and height attributes.",
    fixSteps: [
      "Add loading=\"lazy\" to product grid, gallery, and footer images.",
      "Do NOT lazy-load the primary hero or LCP image (first image above the fold).",
      "Add width and height attributes matching the image aspect ratio.",
    ],
    shopifyFixSteps: [
      "Use {{ image | image_url: width: 800 | image_tag: loading: 'lazy' }} in card-product.liquid and gallery snippets.",
      "Pass fetchpriority: 'high' and loading: 'eager' only on the main hero banner.",
    ],
    docsUrl: "https://web.dev/articles/browser-level-image-lazy-loading",
    evaluate(ctx) {
      if (ctx.pages.length === 0) {
        return {
          status: "unknown",
          summary: "No pages crawled.",
          unknownReason: "Crawl returned zero HTML pages.",
        };
      }
      const evidence: EvidenceItem[] = [];
      let totalChecked = 0;
      let passed = 0;

      for (const page of ctx.pages) {
        const belowFold = page.images.filter((i) => !i.isFirstScreenCandidate);
        if (belowFold.length === 0) continue;

        let missingLazy = 0;
        let missingDims = 0;
        for (const img of belowFold) {
          totalChecked += 1;
          const hasLazy = img.loading === "lazy";
          const hasDims = Boolean(img.width && img.height);
          if (!hasLazy) missingLazy += 1;
          if (!hasDims) missingDims += 1;
          if (hasLazy && hasDims) passed += 1;
        }

        if (missingLazy > 0 || missingDims > 0) {
          evidence.push({
            url: page.finalUrl,
            detail: `Out of ${belowFold.length} below-the-fold image(s): ${missingLazy} missing loading="lazy", ${missingDims} missing width/height attributes.`,
          });
        }
      }

      if (totalChecked === 0) {
        return {
          status: "unknown",
          summary: "Too few images on crawled pages to evaluate below-the-fold lazy loading.",
          unknownReason: "Fewer than 3 images found per page.",
        };
      }

      return {
        status: evidence.length === 0 ? "pass" : "fail",
        checkedCount: totalChecked,
        passedCount: passed,
        failedCount: totalChecked - passed,
        summary:
          evidence.length === 0
            ? `All ${totalChecked} below-the-fold images include lazy loading and explicit dimensions.`
            : `${totalChecked - passed} of ${totalChecked} below-the-fold images lack lazy loading or dimensions.`,
        evidence,
      };
    },
  },
  {
    id: "perf-render-blocking",
    name: "Render-Blocking Scripts & Stylesheets in <head>",
    category: "performance",
    description:
      "Flags synchronous <script src> tags without async/defer/module in <head> and excessive blocking stylesheets.",
    severity: "high",
    difficulty: "moderate",
    whyItMatters:
      "Synchronous scripts in <head> pause HTML parsing and block First Contentful Paint (FCP), making the storefront appear blank to mobile shoppers.",
    recommendation:
      "Add defer or async to non-critical <head> scripts, move inline non-essential widgets out of <head>, and consolidate stylesheets.",
    fixSteps: [
      "Add defer or async to external <script src> tags inside <head>.",
      "Inline critical above-the-fold CSS where practical and keep external stylesheets minimal (<= 6).",
    ],
    shopifyFixSteps: [
      "Inspect theme.liquid <head> for third-party app snippets adding synchronous <script> tags and add defer=\"defer\".",
      "Disable unused theme features or legacy jQuery scripts injected by uninstalled apps.",
    ],
    docsUrl: "https://web.dev/articles/render-blocking-resources",
    evaluate(ctx) {
      if (ctx.pages.length === 0) {
        return {
          status: "unknown",
          summary: "No pages crawled.",
          unknownReason: "Crawl returned zero HTML pages.",
        };
      }

      const evidence: EvidenceItem[] = [];
      let passed = 0;

      for (const page of ctx.pages) {
        const blockingScripts = page.scripts.filter(
          (s) =>
            s.inHead &&
            !s.async &&
            !s.defer &&
            s.type !== "module" &&
            !(s.src ?? "").includes("trekkie"),
        );
        const blockingCss = page.stylesheets.filter(
          (st) => st.inHead && (!st.media || st.media === "all" || st.media === "screen"),
        );

        if (blockingScripts.length > 0 || blockingCss.length > 6) {
          evidence.push({
            url: page.finalUrl,
            detail: `${blockingScripts.length} synchronous <script> in <head> and ${blockingCss.length} blocking stylesheet(s).`,
            value: blockingScripts.length,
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
            ? `No synchronous render-blocking <head> scripts or excessive stylesheets across ${ctx.pages.length} pages.`
            : `${ctx.pages.length - passed} page(s) have render-blocking <head> resources.`,
        evidence,
      };
    },
  },
  {
    id: "perf-third-party-scripts",
    name: "Third-Party Script & App Bloat Inventory",
    category: "performance",
    description:
      "Inventories external third-party script origins (analytics, chat widgets, reviews, upsell apps) across crawled pages.",
    severity: "medium",
    difficulty: "moderate",
    whyItMatters:
      "Every Shopify app that injects front-end JavaScript adds DNS lookups, main-thread execution time, and potential Total Blocking Time (TBT) regressions.",
    recommendation:
      "Audit installed third-party scripts regularly, remove scripts left behind by uninstalled apps, and keep distinct external script origins <= 6 on storefront templates.",
    fixSteps: [
      "Review the list of third-party script origins detected on your storefront.",
      "Remove leftover script tags from apps you no longer use.",
      "Defer chat widgets, review carousels, and non-essential trackers until interaction or idle.",
    ],
    shopifyFixSteps: [
      "Check Online Store → Themes → Edit code → theme.liquid for hardcoded third-party <script> tags from old apps.",
      "Prefer Shopify App Embeds (Theme Customizer → App embeds) so uninstalling an app cleanly removes its storefront script.",
    ],
    docsUrl: "https://web.dev/articles/optimizing-third-party-javascript",
    evaluate(ctx) {
      if (ctx.pages.length === 0) {
        return {
          status: "unknown",
          summary: "No pages crawled.",
          unknownReason: "Crawl returned zero HTML pages.",
        };
      }

      const evidence: EvidenceItem[] = [];
      let passed = 0;

      for (const page of ctx.pages) {
        const origins = Array.from(
          new Set(
            page.scripts
              .filter((s) => s.isThirdParty && s.origin)
              .map((s) => s.origin as string),
          ),
        );

        if (origins.length > 6) {
          evidence.push({
            url: page.finalUrl,
            detail: `${origins.length} distinct third-party script origins detected: ${origins.slice(0, 8).join(", ")}${origins.length > 8 ? "…" : ""}`,
            value: origins.length,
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
            ? `Third-party script footprint is lean (<= 6 external origins per page).`
            : `${ctx.pages.length - passed} page(s) load more than 6 third-party script origins.`,
        evidence,
      };
    },
  },
  {
    id: "perf-core-web-vitals",
    name: "Core Web Vitals (LCP, CLS & TTFB)",
    category: "performance",
    description:
      "Evaluates Largest Contentful Paint (LCP <= 2500 ms), Cumulative Layout Shift (CLS <= 0.1), and TTFB (<= 800 ms) when runtime measurements are available.",
    severity: "high",
    difficulty: "hard",
    whyItMatters:
      "Google's Core Web Vitals directly measure real user loading speed and visual stability, influencing both search rankings and storefront conversion rates.",
    recommendation:
      "Keep LCP under 2.5s, CLS under 0.1, and TTFB under 800ms by preloading hero images, reserving image/banner heights, and minimizing render-blocking JS.",
    fixSteps: [
      "Optimize LCP element (usually hero banner or main product photo) with fetchpriority=\"high\" and fast CDN sizing.",
      "Eliminate CLS by reserving explicit aspect ratios on images, announcement bars, and dynamic review badges.",
      "Reduce server/edge TTFB by avoiding heavy Liquid loops and excessive section rendering.",
    ],
    shopifyFixSteps: [
      "Preload the main product/hero image in theme.liquid and avoid hiding above-the-fold elements via JS fade-in animations.",
      "Use Shopify's built-in Web Performance dashboard (Analytics → Reports → Web Performance) alongside PageSpeed Insights.",
    ],
    docsUrl: "https://web.dev/articles/vitals",
    evaluate(ctx) {
      const cwv = ctx.coreWebVitals;
      if (cwv.source === "unavailable") {
        return {
          status: "unknown",
          summary: "Core Web Vitals could not be measured in this run.",
          unknownReason: cwv.note ?? "Playwright and PageSpeed Insights were both unavailable.",
        };
      }

      const evidence: EvidenceItem[] = [];
      let checks = 0;
      let passed = 0;

      if (typeof cwv.lcpMs === "number") {
        checks += 1;
        if (cwv.lcpMs > 2500) {
          evidence.push({
            url: ctx.finalUrl,
            detail: `LCP is ${cwv.lcpMs} ms (target <= 2500 ms, source: ${cwv.source}).`,
            value: cwv.lcpMs,
          });
        } else {
          passed += 1;
        }
      }

      if (typeof cwv.cls === "number") {
        checks += 1;
        if (cwv.cls > 0.1) {
          evidence.push({
            url: ctx.finalUrl,
            detail: `CLS is ${cwv.cls} (target <= 0.1, source: ${cwv.source}).`,
            value: cwv.cls,
          });
        } else {
          passed += 1;
        }
      }

      if (typeof cwv.ttfbMs === "number") {
        checks += 1;
        if (cwv.ttfbMs > 800) {
          evidence.push({
            url: ctx.finalUrl,
            detail: `TTFB is ${cwv.ttfbMs} ms (target <= 800 ms, source: ${cwv.source}).`,
            value: cwv.ttfbMs,
          });
        } else {
          passed += 1;
        }
      }

      if (checks === 0) {
        return {
          status: "unknown",
          summary: "Browser ran, but no LCP/CLS/TTFB entries were captured.",
          unknownReason: "PerformanceObserver did not emit LCP/CLS/TTFB metrics within the page load window.",
        };
      }

      return {
        status: evidence.length === 0 ? "pass" : "fail",
        checkedCount: checks,
        passedCount: passed,
        failedCount: evidence.length,
        summary:
          evidence.length === 0
            ? `Measured Core Web Vitals passed thresholds (${cwv.source}).`
            : `${evidence.length} of ${checks} measured Core Web Vitals exceeded recommended thresholds.`,
        evidence,
      };
    },
  },
];
