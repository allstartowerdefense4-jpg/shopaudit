import type { EvidenceItem } from "@shopaudit/shared";
import type { AuditRule } from "./types.js";

export const accessibilityRules: AuditRule[] = [
  {
    id: "a11y-image-alt-text",
    name: "Image Alternative Text (WCAG 1.1.1)",
    category: "accessibility",
    description:
      "Checks that images include an alt attribute and that linked/product images do not have empty alt text.",
    severity: "high",
    difficulty: "easy",
    whyItMatters:
      "Screen readers rely on alt text to describe product photos and linked banners to blind and low-vision shoppers. Alt text also helps Google Image Search understand your products.",
    recommendation:
      "Add descriptive alt text to every product and informational image, and use alt=\"\" strictly for purely decorative icons.",
    fixSteps: [
      "Add alt=\"...\" to every <img> missing the attribute.",
      "Ensure linked images (inside <a> tags) that serve as the sole link content have descriptive alt text.",
    ],
    shopifyFixSteps: [
      "In Shopify Admin → Products, click each product image and set its 'Alt text'.",
      "In Online Store → Themes → Customize, fill in the Image alt text field for hero banners and collection promo blocks.",
    ],
    docsUrl: "https://www.w3.org/WAI/tutorials/images/",
    manualReviewNote:
      "Automated checks verify alt attribute presence; humans should confirm alt descriptions accurately describe the product.",
    evaluate(ctx) {
      if (ctx.pages.length === 0) {
        return {
          status: "unknown",
          summary: "No pages crawled.",
          unknownReason: "Crawl returned zero HTML pages.",
        };
      }

      const evidence: EvidenceItem[] = [];
      let totalImgs = 0;
      let passedImgs = 0;

      for (const page of ctx.pages) {
        let missingAttr = 0;
        let emptyLinked = 0;

        for (const img of page.images) {
          totalImgs += 1;
          if (img.alt === null) {
            missingAttr += 1;
          } else if (img.alt === "" && img.inAnchor) {
            emptyLinked += 1;
          } else {
            passedImgs += 1;
          }
        }

        if (missingAttr > 0 || emptyLinked > 0) {
          evidence.push({
            url: page.finalUrl,
            detail: `${missingAttr} image(s) missing alt attribute; ${emptyLinked} linked image(s) with empty alt="".`,
          });
        }
      }

      if (totalImgs === 0) {
        return {
          status: "unknown",
          summary: "No images found on crawled pages.",
          unknownReason: "Zero <img> elements found.",
        };
      }

      return {
        status: evidence.length === 0 ? "pass" : "fail",
        checkedCount: totalImgs,
        passedCount: passedImgs,
        failedCount: totalImgs - passedImgs,
        manualReviewRequired: true,
        summary:
          evidence.length === 0
            ? `All ${totalImgs} inspected images have valid alt attributes.`
            : `${totalImgs - passedImgs} of ${totalImgs} images have missing or invalid alt attributes.`,
        evidence,
      };
    },
  },
  {
    id: "a11y-form-labels",
    name: "Accessible Form Input Labels (WCAG 1.3.1 / 4.1.2)",
    category: "accessibility",
    description:
      "Checks that visible form inputs (search bars, newsletter signups, variant selectors) have a <label>, aria-label, or aria-labelledby.",
    severity: "high",
    difficulty: "easy",
    whyItMatters:
      "Placeholders disappear as soon as a shopper types and are not reliably announced by all assistive technologies. Unlabeled checkout, search, or newsletter inputs block keyboard and screen-reader users.",
    recommendation:
      "Associate every visible input, select, and textarea with a <label for=\"...\"> or an explicit aria-label / aria-labelledby attribute.",
    fixSteps: [
      "Pair each form input with a <label for=\"input-id\"> element.",
      "For compact search bars or icon-only inputs, add a visually hidden <label> or aria-label.",
    ],
    shopifyFixSteps: [
      "Inspect snippets/header-search.liquid and sections/footer.liquid newsletter forms in your theme.",
      "Add class=\"visually-hidden\" <label> elements or aria-label=\"{{ 'general.search.search' | t }}\" to inputs.",
    ],
    docsUrl: "https://www.w3.org/WAI/tutorials/forms/labels/",
    evaluate(ctx) {
      if (ctx.pages.length === 0) {
        return {
          status: "unknown",
          summary: "No pages crawled.",
          unknownReason: "Crawl returned zero HTML pages.",
        };
      }

      const evidence: EvidenceItem[] = [];
      let totalControls = 0;
      let labeledControls = 0;

      for (const page of ctx.pages) {
        const unlabeled: string[] = [];
        for (const ctrl of page.formControls) {
          totalControls += 1;
          const hasLabel =
            ctrl.hasLabelFor ||
            ctrl.wrappedInLabel ||
            Boolean(ctrl.ariaLabel) ||
            Boolean(ctrl.ariaLabelledBy) ||
            Boolean(ctrl.title);
          if (hasLabel) {
            labeledControls += 1;
          } else {
            unlabeled.push(`${ctrl.tag}[type="${ctrl.type}"${ctrl.name ? `, name="${ctrl.name}"` : ""}]`);
          }
        }
        if (unlabeled.length > 0) {
          evidence.push({
            url: page.finalUrl,
            detail: `${unlabeled.length} unlabeled form control(s): ${unlabeled.slice(0, 4).join(", ")}${unlabeled.length > 4 ? "…" : ""}`,
          });
        }
      }

      if (totalControls === 0) {
        return {
          status: "unknown",
          summary: "No visible form controls detected on crawled pages.",
          unknownReason: "Zero non-hidden form controls parsed.",
        };
      }

      return {
        status: evidence.length === 0 ? "pass" : "fail",
        checkedCount: totalControls,
        passedCount: labeledControls,
        failedCount: totalControls - labeledControls,
        summary:
          evidence.length === 0
            ? `All ${totalControls} visible form controls have accessible labels.`
            : `${totalControls - labeledControls} of ${totalControls} form controls lack accessible labels.`,
        evidence,
      };
    },
  },
  {
    id: "a11y-document-landmarks",
    name: "HTML Lang, Main Landmark & Pinch-Zoom Viewport",
    category: "accessibility",
    description:
      "Verifies <html lang>, a <main> landmark, and a viewport meta tag that does not disable user pinch-to-zoom.",
    severity: "medium",
    difficulty: "easy",
    whyItMatters:
      "Screen readers need <html lang> to select the right voice pronunciation, <main> to skip repetitive headers, and zoom-enabled viewports for low-vision shoppers.",
    recommendation:
      "Ensure <html lang=\"...\"> is set, wrap primary page content in <main>, and never set user-scalable=no or maximum-scale=1 in viewport meta.",
    fixSteps: [
      "Add lang=\"{{ request.locale.iso_code }}\" on <html>.",
      "Wrap main template content in a single <main id=\"MainContent\"> landmark.",
      "Remove user-scalable=no and maximum-scale=1 from <meta name=\"viewport\">.",
    ],
    shopifyFixSteps: [
      "Check layout/theme.liquid to confirm <html lang=\"{{ request.locale.iso_code }}\"> and <main id=\"MainContent\" role=\"main\"> are present.",
    ],
    docsUrl: "https://www.w3.org/WAI/WCAG21/Understanding/language-of-page.html",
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
        const problems: string[] = [];
        if (!page.lang) problems.push("missing <html lang>");
        if (!page.hasMainLandmark) problems.push("missing <main> landmark");
        const vp = (page.viewport ?? "").toLowerCase();
        if (vp.includes("user-scalable=no") || /maximum-scale\s*=\s*1(\.0)?\b/.test(vp)) {
          problems.push("viewport disables pinch-to-zoom");
        }
        if (problems.length > 0) {
          evidence.push({
            url: page.finalUrl,
            detail: problems.join("; "),
          });
        } else {
          passed += 1;
        }
      }

      return {
        status: evidence.length === 0 ? "pass" : "fail",
        checkedCount: ctx.pages.length,
        passedCount: passed,
        failedCount: evidence.length,
        summary:
          evidence.length === 0
            ? `All ${ctx.pages.length} pages declare <html lang>, <main> landmark, and zoomable viewport.`
            : `${evidence.length} page(s) have document landmark or viewport accessibility issues.`,
        evidence,
      };
    },
  },
  {
    id: "a11y-axe-automated",
    name: "WCAG 2.1 Automated Audit (axe-core: Contrast, ARIA & Semantics)",
    category: "accessibility",
    description:
      "Runs axe-core inside headless Chromium to check WCAG 2.0/2.1 Level A and AA rules including color contrast, ARIA attributes, and accessible names.",
    severity: "critical",
    difficulty: "moderate",
    whyItMatters:
      "Automated WCAG rules catch high-impact barriers like low text contrast, broken ARIA roles, and unlabeled icon buttons across rendered storefront DOM.",
    recommendation:
      "Resolve all critical and serious axe-core violations, especially color-contrast, button-name, link-name, and aria-valid-attr-value.",
    fixSteps: [
      "Inspect each axe-core violation selector and fix the underlying HTML/CSS contrast or ARIA markup.",
      "Re-run the audit to confirm zero serious/critical violations.",
    ],
    shopifyFixSteps: [
      "Update theme color scheme tokens in Online Store → Themes → Customize → Theme settings → Colors to meet 4.5:1 contrast for body text.",
      "Add visually-hidden labels to icon-only cart, search, and menu buttons in header.liquid.",
    ],
    docsUrl: "https://dequeuniversity.com/rules/axe/",
    manualReviewNote:
      "Automated axe-core checks cover ~30–50% of WCAG criteria; any 'incomplete' items require human visual/screen-reader inspection.",
    evaluate(ctx) {
      if (!ctx.playwright.used || ctx.playwright.metrics.length === 0) {
        return {
          status: "unknown",
          summary: "axe-core runtime accessibility scan did not run.",
          unknownReason:
            ctx.playwright.skippedReason ?? "Playwright browser scan was disabled or unavailable.",
          manualReviewRequired: true,
        };
      }

      const evidence: EvidenceItem[] = [];
      let totalViolations = 0;

      for (const m of ctx.playwright.metrics) {
        for (const v of m.axeViolations) {
          totalViolations += 1;
          evidence.push({
            url: m.url,
            selector: v.sampleTargets.join(", "),
            detail: `[${v.impact ?? "unknown"}] ${v.id}: ${v.help} (${v.nodesCount} element(s))`,
            value: v.nodesCount,
          });
        }
      }

      return {
        status: evidence.length === 0 ? "pass" : "fail",
        checkedCount: ctx.playwright.metrics.length,
        passedCount: evidence.length === 0 ? ctx.playwright.metrics.length : 0,
        failedCount: totalViolations,
        manualReviewRequired: true,
        summary:
          evidence.length === 0
            ? `axe-core passed WCAG 2.1 A/AA automated checks on ${ctx.playwright.metrics.length} rendered page(s).`
            : `axe-core reported ${totalViolations} WCAG 2.1 rule violation(s) across ${ctx.playwright.metrics.length} rendered page(s).`,
        evidence,
      };
    },
  },
  {
    id: "a11y-keyboard-focus",
    name: "Keyboard Navigation & Accessible Interactive Controls",
    category: "accessibility",
    description:
      "Checks rendered pages in headless Chromium for a skip-to-content link, absence of positive tabindex traps, and accessible names on visible buttons/links.",
    severity: "high",
    difficulty: "moderate",
    whyItMatters:
      "Keyboard-only shoppers rely on logical Tab order, skip links, and named buttons to browse products and complete checkout without a mouse.",
    recommendation:
      "Provide a 'Skip to content' link as the first focusable element, remove tabindex > 0 attributes, and ensure every visible button/link has text or aria-label.",
    fixSteps: [
      "Add a skip-to-content link targeting #MainContent at the top of <body>.",
      "Replace any positive tabindex (e.g. tabindex=\"5\") with natural DOM order.",
      "Ensure icon buttons (close modal, cart drawer, carousel arrows) have aria-label or visually hidden text.",
    ],
    shopifyFixSteps: [
      "Verify layout/theme.liquid includes <a class=\"skip-to-content-link button visually-hidden\" href=\"#MainContent\"> at the top of <body>.",
    ],
    docsUrl: "https://www.w3.org/WAI/WCAG21/Understanding/bypass-blocks.html",
    manualReviewNote:
      "Manual Tab-key testing across cart drawers, mega-menus, and modals is still required to verify focus trapping and visible focus rings.",
    evaluate(ctx) {
      if (!ctx.playwright.used || ctx.playwright.metrics.length === 0) {
        return {
          status: "unknown",
          summary: "Keyboard DOM checks could not run without Playwright.",
          unknownReason:
            ctx.playwright.skippedReason ?? "Playwright browser scan was disabled or unavailable.",
          manualReviewRequired: true,
        };
      }

      const evidence: EvidenceItem[] = [];
      let passed = 0;

      for (const m of ctx.playwright.metrics) {
        const problems: string[] = [];
        if (!m.hasSkipLink) problems.push("no skip-to-content link detected near top of page");
        if (m.positiveTabindexCount > 0) {
          problems.push(`${m.positiveTabindexCount} element(s) use positive tabindex > 0`);
        }
        if (m.interactiveWithoutNameCount > 0) {
          problems.push(
            `${m.interactiveWithoutNameCount} visible button/link element(s) lack an accessible name`,
          );
        }

        if (problems.length > 0) {
          evidence.push({ url: m.url, detail: problems.join("; ") });
        } else {
          passed += 1;
        }
      }

      return {
        status: evidence.length === 0 ? "pass" : "fail",
        checkedCount: ctx.playwright.metrics.length,
        passedCount: passed,
        failedCount: evidence.length,
        manualReviewRequired: true,
        summary:
          evidence.length === 0
            ? `Keyboard skip-link, tabindex, and interactive control checks passed on ${ctx.playwright.metrics.length} rendered page(s).`
            : `Keyboard readiness issues detected on ${evidence.length} rendered page(s).`,
        evidence,
      };
    },
  },
];
