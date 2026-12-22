import type { ParsedPage } from "../crawl/types.js";
import { pageRule, UNMEASURED } from "./pageRule.js";
import { compareOfferPrices } from "./compareOfferPrices.js";
import { evaluateOfferCurrencies } from "./offerCurrency.js";
import { evaluateRequestedVariant } from "./requestedVariant.js";
import { hasType, objects, schema } from "./structuredData.js";

const shop = {
  category: "shopify",
  severity: "medium",
  assessment: "heuristic",
  difficulty: "moderate",
} as const;
const productDocs = "https://help.shopify.com/en/manual/products/details";
const merchantDocs =
  "https://developers.google.com/search/docs/appearance/structured-data/merchant-listing";
const productTheme =
  "Compare product data with the output of {{ product | structured_data }} in a theme preview.";
const offerMeta = {
  ...shop,
  docsUrl: merchantDocs,
  selector: 'script[type="application/ld+json"]',
  shopify: productTheme,
};
const supportedStock = new Set([
  "BackOrder",
  "Discontinued",
  "InStock",
  "InStoreOnly",
  "LimitedAvailability",
  "MadeToOrder",
  "OnlineOnly",
  "OutOfStock",
  "PreOrder",
  "PreSale",
  "Reserved",
  "SoldOut",
]);
function decimal(value: unknown) {
  if (typeof value === "number") return Number.isFinite(value) ? value : NaN;
  return typeof value === "string" && /^-?\d+(?:\.\d+)?$/.test(value.trim()) ? Number(value) : NaN;
}
function validPrice(value: unknown) {
  const amount = decimal(value);
  return Number.isFinite(amount) && amount >= 0;
}
function productHeading(page: ParsedPage) {
  return page.signals?.mainHeading?.trim().toLowerCase();
}
function navigable(page: ParsedPage, feature: "cart" | "search" | "contact", missing: string) {
  if (page.pageType !== "home") return null;
  return !page.signals ? UNMEASURED : page.signals[feature] ? undefined : missing;
}
function offerCheck(
  page: ParsedPage,
  inspect: (offer: Record<string, unknown>) => boolean,
  message: string,
) {
  if (page.pageType !== "product") return null;
  const { offers } = schema(page);
  if (!offers.length) return null;
  const invalid = offers.filter((offer) => !inspect(offer));
  if (invalid.length) return `${invalid.length} of ${offers.length} offer(s): ${message}.`;
}

const staticVariantIdRule = pageRule({
  ...shop,
  id: "shopify-variant-id",
  name: "Variant IDs in add-to-cart forms",
  severity: "high",
  description:
    "Inspects static /cart/add forms for a variant ID value or populated selector, including controls associated via form ID. On a variant landing URL, compares the requested ID with the initial primary form.",
  whyItMatters: "A form with no selected variant can prevent a purchase or add the wrong option.",
  fix: "Connect the variant picker to the form's id field and verify each selection in a theme preview. No submission was performed.",
  shopify:
    "Compare the product form against product.selected_or_first_available_variant.id; verify JavaScript updates.",
  docsUrl: "https://shopify.dev/docs/storefronts/themes/product-merchandising/variants",
  selector: 'form[action*="/cart/add"]',
  check: ({ pageType, signals: s }) =>
    pageType !== "product"
      ? null
      : !s
        ? UNMEASURED
        : !s.variantControls
          ? null
          : s.missingVariantIds
            ? `${s.missingVariantIds} add-to-cart form(s) have no populated static variant ID. Verify after page load.`
            : undefined,
});
const variantIdRule = {
  ...staticVariantIdRule,
  evaluate: (ctx: Parameters<typeof staticVariantIdRule.evaluate>[0]) =>
    evaluateRequestedVariant(ctx) ?? staticVariantIdRule.evaluate(ctx),
};

export const catalogRules = [
  pageRule({
    ...shop,
    id: "shopify-product-title",
    name: "Product name in the main content",
    difficulty: "easy",
    description:
      "Checks for a non-placeholder primary product name inside the main content rather than a header logo.",
    whyItMatters: "Customers need to recognize the item before choosing a size or color.",
    fix: "Give the product a specific display name and render it prominently in the product section.",
    shopify: "Review the product title and the title block in the product template.",
    docsUrl: productDocs,
    check: (page) => {
      if (page.pageType !== "product") return null;
      if (!page.signals) return UNMEASURED;
      const heading = productHeading(page);
      if (
        !heading ||
        /^(?:product|untitled|product title|example product title|default title)$/.test(heading)
      )
        return "The main product heading is empty, absent or resembles a placeholder.";
    },
  }),
  pageRule({
    ...shop,
    id: "shopify-product-media",
    name: "Product gallery images",
    difficulty: "easy",
    description:
      "Looks for loadable-looking image URLs in common Shopify product gallery wrappers. Does not verify network availability.",
    whyItMatters: "Product imagery helps shoppers judge details and choose variants.",
    fix: "Include a product photograph in the initial gallery. Check custom galleries manually.",
    shopify: "Review product media, then confirm the product template includes the media gallery.",
    docsUrl: "https://help.shopify.com/en/manual/products/product-media",
    check: (page) => {
      if (page.pageType !== "product") return null;
      if (!page.images.some((i) => i.productMedia))
        return "No image URL found in a recognized product gallery. Check custom or script-rendered media.";
    },
  }),
  pageRule({
    ...shop,
    id: "shopify-product-media-alt",
    name: "Descriptive gallery alternatives",
    severity: "low",
    difficulty: "easy",
    description:
      "Flags empty, filename-like or generic alt text on identified product media. Missing alt attributes are checked separately.",
    whyItMatters: "Shoppers using screen readers need to distinguish views and color choices.",
    fix: "Describe distinguishing details of meaningful photos. Leave decorative duplicates silent.",
    shopify: "Review each product media item's alt text, including images assigned to variants.",
    docsUrl: "https://www.w3.org/WAI/tutorials/images/informative/",
    check: (page) => {
      if (page.pageType !== "product") return null;
      const gallery = page.images.filter((i) => i.productMedia && i.alt !== null);
      if (!gallery.length) return null;
      const poor = gallery.filter(
        (i) =>
          !i.alt ||
          /^(?:image|photo|product(?: image)?|img)[\s_-]*\d*$|\.(?:png|jpe?g|webp|avif)$/i.test(
            i.alt,
          ),
      );
      if (poor.length)
        return `Review ${poor.length} empty, filename-like or generic gallery alternative(s).`;
    },
  }),
  pageRule({
    ...offerMeta,
    id: "shopify-offer-prices",
    manualReviewUnmeasured: true,
    name: "Product offer prices",
    assessment: "confirmed",
    severity: "high",
    description:
      "Checks sampled Product offers for numeric prices, aggregate ranges, and explicitly marked same-currency strikethrough prices within one offer.",
    whyItMatters:
      "Currency symbols, localized separators and inverted ranges can make a feed price unreadable.",
    fix: "Output numeric amounts without symbols, ensure lowPrice never exceeds highPrice, and verify that a marked regular price is not below its active price. Verify storefront display separately.",
    check: (page) => {
      const base = offerCheck(
        page,
        (offer) => {
          if (hasType(offer, "AggregateOffer") || "lowPrice" in offer) {
            return (
              validPrice(offer.lowPrice) &&
              (offer.highPrice === undefined ||
                (validPrice(offer.highPrice) &&
                  decimal(offer.highPrice) >= decimal(offer.lowPrice)))
            );
          }
          if ("price" in offer) return validPrice(offer.price);
          return objects(offer.priceSpecification).some((p) => validPrice(p.price));
        },
        "missing, invalid or inverted price",
      );
      if (base !== undefined) return base;
      const comparisons = schema(page).offers.map(compareOfferPrices);
      if (comparisons.includes("inverted"))
        return "A sampled offer declares a strikethrough price below its active price in the same currency. Verify the actual product variant and market display.";
      if (comparisons.includes("unknown")) return UNMEASURED;
    },
  }),
  {
    ...offerMeta,
    id: "shopify-offer-currency",
    name: "Currency codes in product offer markup",
    description:
      "Checks three-letter uppercase priceCurrency values in sampled product offers. Multiple currencies or unresolved references require manual market review.",
    whyItMatters:
      "A missing or malformed code in offer markup makes it harder to interpret a catalog price.",
    recommendation:
      "Check the intended market's product URL. Offer markup alone does not verify what shoppers see or pay.",
    fixSteps: [
      "Check the offer and its price specifications for a three-letter uppercase currency code.",
      "Confirm the intended market's displayed price separately.",
    ],
    shopifyFixSteps: [productTheme],
    manualReviewNote:
      "Test each market URL separately; this check does not measure the price label, conversion or checkout.",
    evaluate: evaluateOfferCurrencies,
  },
  pageRule({
    ...offerMeta,
    id: "shopify-offer-stock",
    name: "Offer availability values",
    assessment: "recommendation",
    description:
      "Checks individual offers, excluding aggregates, for recognized Schema.org ItemAvailability values. Does not query live stock.",
    whyItMatters:
      "Accurate availability markup helps shoppers avoid clicking through to unavailable products.",
    fix: "Map each variant's inventory state to an ItemAvailability value such as InStock or OutOfStock.",
    docsUrl: "https://schema.org/ItemAvailability",
    check: (page) => {
      if (page.pageType !== "product") return null;
      const individual = schema(page).offers.filter((o) => !hasType(o, "AggregateOffer"));
      if (!individual.length) return null;
      const bad = individual.filter(
        (o) =>
          typeof o.availability !== "string" ||
          !supportedStock.has(o.availability.replace(/^https?:\/\/schema\.org\//, "")),
      );
      if (bad.length)
        return `${bad.length} individual offer(s) have missing or unrecognized availability.`;
    },
  }),
  variantIdRule,
  pageRule({
    ...offerMeta,
    id: "shopify-schema-name",
    name: "Structured and displayed product identity",
    description:
      "Compares the main product name with JSON-LD names, allowing variant or brand suffixes and ignoring case.",
    whyItMatters:
      "A mismatched name may mean a template or app is publishing details for a different product.",
    fix: "Check for stale product data or hard-coded recommendations in the primary schema.",
    check: (page) => {
      if (page.pageType !== "product") return null;
      const heading = productHeading(page);
      const { products, groups } = schema(page);
      const names = [...products, ...groups]
        .map((p) => p.name)
        .filter((n): n is string => typeof n === "string" && !!n.trim())
        .map((n) => n.trim().toLowerCase());
      if (!names.length || !heading) return null;
      if (!names.some((name) => name.includes(heading) || heading.includes(name)))
        return "No structured product name overlaps the full displayed primary name.";
    },
  }),
  pageRule({
    ...offerMeta,
    id: "shopify-review-data",
    name: "Aggregate product ratings",
    assessment: "confirmed",
    description:
      "When aggregate ratings are present, checks numeric bounds and a positive integer review or rating count. Does not verify review authenticity.",
    whyItMatters: "Out-of-range ratings and missing counts can make review summaries unusable.",
    fix: "Output a value within the specified rating scale and include a real ratingCount or reviewCount.",
    shopify:
      "Review the ratings integration and remove duplicate schema from old review app snippets.",
    docsUrl: "https://developers.google.com/search/docs/appearance/structured-data/review-snippet",
    check: (page) => {
      if (page.pageType !== "product") return null;
      const { products, groups } = schema(page);
      const ratings = [...groups, ...products].flatMap((p) => objects(p.aggregateRating));
      if (!ratings.length) return null;
      const invalid = ratings.some((r) => {
        const value = decimal(r.ratingValue),
          low = decimal(r.worstRating ?? 1),
          high = decimal(r.bestRating ?? 5);
        const count = decimal(r.ratingCount ?? r.reviewCount);
        return !(
          low < high &&
          value >= low &&
          value <= high &&
          Number.isSafeInteger(count) &&
          count > 0
        );
      });
      if (invalid)
        return "An aggregate rating is outside its declared scale or lacks a positive integer count.";
    },
  }),
  pageRule({
    ...shop,
    id: "shopify-breadcrumb-links",
    name: "Product breadcrumb navigation",
    severity: "low",
    description:
      "Looks for clickable navigation inside recognizable breadcrumb markup, independently of search schema.",
    whyItMatters: "A shopper landing on a product can use a trail to browse the wider selection.",
    fix: "Review whether a clickable trail to the department or collection would simplify browsing.",
    shopify:
      "Check the product template's breadcrumb block or add a collection link with a meaningful label.",
    docsUrl: "https://www.w3.org/WAI/ARIA/apg/patterns/breadcrumb/",
    check: ({ pageType, signals: s }) =>
      pageType !== "product"
        ? null
        : !s
          ? UNMEASURED
          : s.breadcrumbs
            ? undefined
            : "No clickable breadcrumb markup recognized on the product page.",
  }),
  pageRule({
    ...shop,
    id: "shopify-collection-heading",
    name: "Collection heading in the content area",
    difficulty: "easy",
    description:
      "Checks collection content for an identifying primary heading, not just an H1 on a logo or global header.",
    whyItMatters: "Customers need to know which category they are browsing.",
    fix: "Display the category name above its product grid.",
    shopify:
      "Enable the collection title in the collection banner or render collection.title in its heading.",
    docsUrl: "https://shopify.dev/docs/storefronts/themes/architecture/templates/collection",
    check: ({ pageType, signals: s }) =>
      pageType !== "collection"
        ? null
        : !s
          ? UNMEASURED
          : !s.mainHeading ||
              /^(?:collection title|example collection|untitled)$/i.test(s.mainHeading)
            ? "No specific collection H1 found in the content area."
            : undefined,
  }),
  pageRule({
    ...shop,
    id: "shopify-contact",
    name: "Customer support discovery",
    difficulty: "easy",
    description:
      "Looks for contact/support routes, a contact form, email link or phone link in home page HTML.",
    whyItMatters: "Customers need a way to ask about products and resolve order issues.",
    fix: "Link to a contact page or provide a working email or telephone link. Check localized labels manually.",
    shopify: "Review the footer menu and the contact page template.",
    docsUrl: "https://help.shopify.com/en/manual/online-store/add-edit-pages/add-contact-page",
    check: (p) =>
      navigable(
        p,
        "contact",
        "No recognized contact route, contact form, email or telephone link found.",
      ),
  }),
  pageRule({
    ...shop,
    id: "shopify-search",
    name: "Catalog search discovery",
    severity: "low",
    difficulty: "easy",
    description:
      "Looks for an internal search link, search form or labeled search region on the homepage.",
    whyItMatters:
      "Search helps visitors with a specific item in mind, particularly in a large catalog.",
    fix: "If your catalog warrants it, make search easy to find in the header.",
    shopify: "Check the header search settings and the theme's routes.search_url usage.",
    docsUrl: "https://shopify.dev/docs/storefronts/themes/architecture/templates/search",
    check: (p) => navigable(p, "search", "No search entry point recognized in homepage HTML."),
  }),
  pageRule({
    ...shop,
    id: "shopify-cart",
    name: "Cart navigation discovery",
    difficulty: "easy",
    description:
      "Looks for an internal cart link or a recognized cart drawer trigger in the homepage source.",
    whyItMatters: "Shoppers should be able to revisit their cart without adding another product.",
    fix: "Provide a persistent, named link to the cart and check script-driven drawers by hand.",
    shopify: "Review the header's routes.cart_url link and any app-provided cart drawer.",
    docsUrl: "https://shopify.dev/docs/storefronts/themes/architecture/templates/cart",
    check: (p) =>
      navigable(p, "cart", "No link to the cart or known drawer control found on the homepage."),
  }),
];
