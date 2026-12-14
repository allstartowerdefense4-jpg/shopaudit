import type { RuleResult } from "@shopaudit/shared";

const help = "https://help.shopify.com/en/manual/";
const developer = "https://shopify.dev/docs/";
const themes = help + "online-store/themes/customizing-themes/theme-editor";
const navigation = help + "online-store/menus-and-links";
const accessibility = developer + "storefronts/themes/best-practices/accessibility";
const imageTag = developer + "api/liquid/filters/image_tag";

type Guide = {
  where: string;
  work: "content" | "theme" | "mixed";
  reproduce: string;
  verify: string;
  source: string;
  example?: string;
};

const searchListing: Guide = {
  where:
    "Open the affected product or collection in Shopify admin. Edit its Search engine listing. For the homepage, check Online Store → Preferences.",
  work: "content",
  reproduce:
    "View the public HTML source. Compare the title and description with the corresponding fields on other flagged pages.",
  verify:
    "Confirm the new title and description appear once in the source and are specific to this page. Search engines may rewrite snippets.",
  source: help + "promoting-marketing/seo/adding-keywords",
};
const productData: Guide = {
  where:
    "Open Products and select the affected item. Check the visible product details before editing the product template or a schema app.",
  work: "mixed",
  reproduce:
    "Find Product blocks in the page’s application/ld+json scripts. Compare each offer with the corresponding live variant.",
  verify:
    "Validate the rendered markup and compare availability, currency and price against each variant. Avoid a second, conflicting product block.",
  source: developer + "api/liquid/filters/structured_data",
  example: '<script type="application/ld+json">\n  {{ product | structured_data }}\n</script>',
};
const images: Guide = {
  where:
    "Inspect the image section in the theme editor. If output sizes are fixed in Liquid, review a copy of the theme with a developer.",
  work: "mixed",
  reproduce:
    "Open browser developer tools, reload at a mobile width and inspect the image URL, rendered dimensions and transfer size.",
  verify:
    "Test on narrow and wide screens. Check that image space is reserved, the main image loads promptly and later images are appropriately sized.",
  source: imageTag,
  example:
    "{{ product.featured_image | image_url: width: 1200 | image_tag: widths: '360, 720, 1200' }}",
};
const links: Guide = {
  where:
    "For menu links, open Content → Menus. Otherwise update the source product, page or theme section that contains the link.",
  work: "content",
  reproduce:
    "Open the affected source page and locate the destination in the link markup. Check the destination and any redirects.",
  verify:
    "Follow the edited link from the storefront. Confirm it reaches the intended page or section without an error.",
  source: navigation,
};
const code: Guide = {
  where:
    "Check the relevant section in Online Store → Themes. If an app generates the output, inspect its settings before changing Liquid.",
  work: "theme",
  reproduce:
    "View source for a listed URL and compare the reported markup with the rendered DOM in browser developer tools.",
  verify:
    "Preview the corrected template and recheck the same URL. Test a second page using this template for regressions.",
  source: themes,
};
const fallback: Record<RuleResult["category"], Guide> = {
  seo: code,
  shopify: { ...code, work: "mixed" },
  accessibility: {
    ...code,
    reproduce:
      "Inspect the reported element in the browser accessibility tree. Check its name, role and state, then navigate with Tab and Shift+Tab.",
    verify:
      "Repeat the interaction using a keyboard and screen reader. Rerun the automated check as a second test, not as a guarantee of compliance.",
    source: accessibility,
  },
  performance: {
    ...code,
    work: "mixed",
    reproduce:
      "Reload the affected page with developer tools open. Compare the Network and Performance panels against the evidence.",
    verify:
      "Repeat under the same device, connection and cache settings. Check that product selection and cart interactions still work.",
  },
};

const guides: Record<string, Guide> = {
  "seo-page-title": searchListing,
  "seo-meta-description": searchListing,
  "seo-broken-internal-links": links,
  "seo-fragment-targets": links,
  "seo-incoming-links": links,
  "shopify-policy-links": {
    ...links,
    where:
      "Confirm which policies are published. In Content → Menus, check the menu used by your footer and its policy destinations.",
  },
  "shopify-product-schema": productData,
  "shopify-product-description-quality": {
    work: "content",
    where: "Go to Products. Select the product and review its description.",
    reproduce:
      "Compare the visible description with another flagged item. Ignore repeated navigation and footer text.",
    verify: "Check the product page on mobile for product-specific facts and readable formatting.",
    source: help + "products/add-update-products/",
  },
  "shopify-collection-seo": {
    ...searchListing,
    where:
      "Open Products → Collections and choose the collection. Review the description and Search engine listing.",
    source: help + "products/collections/collection-settings",
  },
  "shopify-favicon": {
    work: "content",
    where:
      "In the theme editor, open Theme settings and find Logo or Favicon, depending on your theme.",
    reproduce: "Check the page head for a link with rel=icon.",
    verify: "Load a new private tab and confirm the icon appears and its URL returns an image.",
    source: help + "online-store/images/add-favicon",
  },
  "a11y-image-alt-text": {
    work: "mixed",
    where:
      "For product photos, open Products and select the media item. For theme imagery, check the image setting on its section.",
    reproduce:
      "Inspect the image’s alt attribute and accessible name. Decide whether it conveys information, serves a link, or is decorative.",
    verify:
      "Confirm a screen reader conveys the meaning or action once. Purely decorative images should have an empty alt attribute.",
    source: help + "products/product-media/add-alt-text",
  },
  "perf-image-lazy-loading": images,
  "perf-image-optimization": images,
  "shopify-image-cdn-dimensions": images,
  "seo-robots-sitemap": {
    ...code,
    work: "mixed",
    where:
      "Check the public sitemap and robots files before editing anything. Confirm intentional exclusions with the store owner.",
    reproduce:
      "Open /robots.txt and /sitemap.xml on the store domain. Compare the response with the audit evidence.",
    verify:
      "Confirm that the sitemap contains the intended public URLs and private areas remain excluded.",
    source: help + "promoting-marketing/seo/find-site-map",
  },
  "seo-canonical-url": {
    ...code,
    example: '<link rel="canonical" href="{{ canonical_url }}">',
    verify:
      "Check that the page outputs one intended canonical URL and that the target is reachable.",
  },
};

export function fixGuide(rule: RuleResult) {
  const guide = Object.hasOwn(guides, rule.id) ? guides[rule.id] : fallback[rule.category];
  const work = {
    content: "Start in admin. Theme editing and developer help usually aren’t needed.",
    mixed: "Check settings first. Ask a developer if the theme or an app overrides them.",
    theme: "Developer review recommended. Test any code changes on a duplicate theme.",
  };
  return { ...guide, owner: work[guide.work] };
}

const status = { fail: 0, unknown: 1, pass: 2, not_applicable: 3 };
const severity = { critical: 0, high: 1, medium: 2, low: 3 };
const confidence = { confirmed: 0, recommendation: 1, heuristic: 2 };
const difficulty = { easy: 0, moderate: 1, hard: 2 };
export function priority(a: RuleResult, b: RuleResult) {
  return (
    status[a.status] - status[b.status] ||
    severity[a.severity] - severity[b.severity] ||
    (a.assessment ? confidence[a.assessment] : 1) - (b.assessment ? confidence[b.assessment] : 1) ||
    b.affectedUrls.length - a.affectedUrls.length ||
    difficulty[a.difficulty] - difficulty[b.difficulty] ||
    a.name.localeCompare(b.name)
  );
}

const prerequisites: Record<string, string[]> = {
  "shopify-product-schema": ["seo-json-ld-syntax"],
  "seo-organization-schema": ["seo-json-ld-syntax"],
  "seo-breadcrumb-schema": ["seo-json-ld-syntax"],
  "seo-canonical-destination": ["seo-canonical-conflicts"],
  "seo-page-title": ["seo-conflicting-metadata"],
  "seo-meta-description": ["seo-conflicting-metadata"],
  "a11y-aria-references": ["a11y-duplicate-ids"],
};

// Remove each task before recursion so even a cyclic future dependency can't loop.
export function plan(rules: RuleResult[]) {
  const pending = new Map(
    rules
      .filter((r) => r.status === "fail")
      .sort(priority)
      .map((r) => [r.id, r]),
  );
  const result: RuleResult[] = [];
  function emit(id: string) {
    const rule = pending.get(id);
    if (!rule) return;
    pending.delete(id);
    if (Object.hasOwn(prerequisites, id)) for (const key of prerequisites[id]) emit(key);
    result.push(rule);
  }
  for (const id of pending.keys()) emit(id);
  return result;
}
