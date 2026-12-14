import type { ParsedPage } from "../crawl/types.js";
import { pageRule, UNMEASURED } from "./pageRule.js";
import { hasType, objects, schema } from "./structuredData.js";

const seo = {
  category: "seo",
  severity: "medium",
  assessment: "confirmed",
  difficulty: "moderate",
} as const;
const google = "https://developers.google.com/search/docs/";
const canonicalDocs = google + "crawling-indexing/consolidate-duplicate-urls";
const languageDocs = google + "specialty/international/localized-versions";
const layout =
  "Check metadata snippets in layout/theme.liquid and compare the output with any SEO app embeds.";
function http(value: string | undefined) {
  if (!value || !/^https?:\/\//i.test(value)) return;
  try {
    const url = new URL(value);
    if (url.username || url.password) return;
    url.hash = "";
    return url.href;
  } catch {
    return;
  }
}
export function noIndex(page: ParsedPage) {
  return /\b(?:noindex|none)\b/i.test(
    `${page.robotsMeta ?? ""},${page.headers["x-robots-tag"] ?? ""}`,
  );
}
function primary(page: ParsedPage) {
  return !noIndex(page) && (!page.canonical || http(page.canonical) === page.finalUrl);
}
export const discoveryRules = [
  pageRule({
    ...seo,
    id: "seo-conflicting-metadata",
    name: "Repeated search snippet fields",
    description:
      "Counts title and description declarations in each document head, separate from duplicates across URLs.",
    whyItMatters: "Two competing snippets make it unclear which version an integration will use.",
    fix: "Keep one title and one meta description in the head.",
    shopify: layout,
    docsUrl: google + "appearance/title-link",
    selector: 'head title, head meta[name="description"]',
    check: ({ signals: s }) =>
      !s
        ? UNMEASURED
        : s.titleCount > 1 || s.descriptionCount > 1
          ? `Found ${s.titleCount} titles and ${s.descriptionCount} meta descriptions in one head.`
          : undefined,
  }),
  pageRule({
    ...seo,
    id: "seo-multiple-h1",
    name: "Multiple primary headings",
    severity: "low",
    assessment: "recommendation",
    description:
      "Reports more than one nonempty H1 for editorial review, not as a ranking penalty.",
    whyItMatters: "One clear primary heading can make the page easier to scan.",
    fix: "Review whether a prominent secondary title belongs under an H2 instead.",
    shopify: "Look for duplicate headings in the global logo and page sections.",
    docsUrl: "https://www.w3.org/WAI/tutorials/page-structure/headings/",
    selector: "h1",
    check: ({ headings }) => {
      const count = headings.filter((h) => h.level === 1 && h.text).length;
      return !count
        ? null
        : count > 1
          ? `${count} nonempty H1 headings. Review page structure.`
          : undefined;
    },
  }),
  pageRule({
    ...seo,
    id: "seo-canonical-conflicts",
    name: "Conflicting canonical targets",
    severity: "high",
    description:
      "Compares distinct canonical URLs declared in one head, resolving relative paths and ignoring fragments.",
    whyItMatters:
      "Conflicting signals can lead a search engine to select a different preferred page.",
    fix: "Remove redundant declarations and use one preferred URL.",
    shopify: "Keep a single canonical_url output; review any duplicate injected by an app.",
    docsUrl: canonicalDocs,
    selector: 'link[rel~="canonical"]',
    check: ({ signals, finalUrl }) => {
      if (!signals) return UNMEASURED;
      const links = signals.canonicalTargets.filter(Boolean);
      if (!links.length) return null;
      const distinct = new Set(
        links.map((href) => {
          try {
            return http(new URL(href, finalUrl).href) ?? href;
          } catch {
            return href;
          }
        }),
      );
      if (distinct.size > 1) return `Found ${distinct.size} different canonical targets.`;
    },
  }),
  pageRule({
    ...seo,
    id: "seo-canonical-destination",
    name: "Unusable canonical destination",
    severity: "high",
    description:
      "Cross-checks declared canonical URLs against HTML and status codes already sampled, without making new requests.",
    whyItMatters:
      "A preferred URL that returns an error or excludes indexing may not appear in search.",
    fix: "Point to an accessible, indexable version or correct the destination.",
    shopify:
      "Check visibility and redirects for the referenced product or collection before editing canonical_url.",
    docsUrl: canonicalDocs,
    check: (page, ctx, pages) => {
      const url = http(page.canonical ?? undefined);
      if (!url || url === page.finalUrl) return null;
      const target = pages.find((p) => p.finalUrl === url || p.url === url);
      if (target)
        return noIndex(target) ? "The sampled canonical destination declares noindex." : undefined;
      const code = ctx.internalLinkChecks.find((link) => link.url === url)?.status;
      if (!code || [401, 403, 429].includes(code)) return UNMEASURED;
      return code >= 400 ? `The canonical destination returned HTTP ${code}.` : UNMEASURED;
    },
  }),
  pageRule({
    ...seo,
    id: "seo-robots-conflicts",
    name: "Conflicting robots directives",
    description:
      "Checks combined robots meta declarations for opposing index or follow instructions.",
    whyItMatters: "Search engines can honor the more restrictive instruction when rules disagree.",
    fix: "Keep a consistent set of page directives and remove any staging-only rules.",
    shopify: layout,
    docsUrl: google + "crawling-indexing/robots-meta-tag",
    selector: 'meta[name="robots"]',
    check: ({ robotsMeta }) => {
      if (!robotsMeta) return null;
      const tokens = new Set(robotsMeta.toLowerCase().split(/[\s,]+/));
      for (const key of ["index", "follow"]) {
        if (
          (tokens.has(key) || tokens.has("all")) &&
          (tokens.has("no" + key) || tokens.has("none"))
        )
          return `Both ${key} and no${key} are requested.`;
      }
    },
  }),
  pageRule({
    ...seo,
    id: "seo-sitemap-consistency",
    name: "Sitemap URLs and index signals",
    assessment: "recommendation",
    description:
      "Checks only pages present in the sampled sitemap for noindex or canonical targets pointing elsewhere.",
    whyItMatters: "A sitemap is most helpful when it lists the URLs intended for search.",
    fix: "Include indexable preferred URLs, not filtered copies or pages excluded from search.",
    shopify:
      "Check the published resource and its template. Shopify generates the sitemap automatically.",
    docsUrl: google + "crawling-indexing/sitemaps/build-sitemap",
    check: (page, ctx) => {
      if (!ctx.sitemap.found || !ctx.sitemap.urls.length) return UNMEASURED;
      if (!ctx.sitemap.urls.includes(page.finalUrl)) return null;
      if (noIndex(page)) return "A listed URL declares noindex.";
      if (!primary(page)) return "A listed URL declares a different or invalid canonical URL.";
    },
  }),
  pageRule({
    ...seo,
    id: "seo-social-image-url",
    name: "Social preview image destination",
    severity: "low",
    description:
      "Checks Open Graph image declarations for an absolute HTTP(S) address; image bytes are not requested.",
    whyItMatters:
      "A relative or data-only link can leave a shared product without a recognizable image.",
    fix: "Declare an absolute URL pointing to a publicly accessible image.",
    shopify:
      "Use the full Shopify CDN URL in your social meta snippet and check its fallback image.",
    docsUrl: "https://ogp.me/",
    selector: 'meta[property="og:image"]',
    check: ({ openGraph: og }) => {
      const url = og["og:image"] || og["og:image:url"];
      return !url
        ? null
        : http(url)
          ? undefined
          : "The social image URL is not an absolute public HTTP(S) address.";
    },
  }),
  pageRule({
    ...seo,
    id: "seo-hreflang-return",
    name: "Reciprocal language links",
    assessment: "recommendation",
    description:
      "Checks return links between localized pages only when both HTML documents were sampled.",
    whyItMatters: "Missing reciprocal links can cause a language pairing to be ignored.",
    fix: "Include both localized URLs in each alternate set. Check sitemap-based alternates separately.",
    shopify: "Verify market languages and locale URLs before editing alternate tags.",
    docsUrl: languageDocs,
    check: (page, _ctx, pages) => {
      const targets = page.hreflangAlternates
        .filter((a) => a.locale.toLowerCase() !== "x-default")
        .map((a) => http(a.href))
        .filter((url) => url && url !== page.finalUrl);
      if (!targets.length) return null;
      const sampled = pages.filter((p) => targets.includes(p.finalUrl));
      if (!sampled.length) return UNMEASURED;
      const missing = sampled.filter(
        (p) => !p.hreflangAlternates.some((a) => http(a.href) === page.finalUrl),
      );
      if (missing.length)
        return `${missing.length} sampled alternate(s) lack a return link in HTML.`;
    },
  }),
  pageRule({
    ...seo,
    id: "seo-page-path",
    name: "Readable URL paths",
    severity: "low",
    assessment: "heuristic",
    difficulty: "easy",
    description:
      "Looks for repeated slash separators, encoded spaces or underscores in page paths, ignoring query strings.",
    whyItMatters: "Readable paths are easier to share and recognize.",
    fix: "Use short, hyphenated handles for new pages. Do not rename established URLs just for this check.",
    shopify:
      "Review the resource handle in its search engine listing; plan redirects if it changes.",
    docsUrl: google + "crawling-indexing/url-structure",
    check: ({ finalUrl }) =>
      /\/\/|%20|_/.test(new URL(finalUrl).pathname)
        ? "Review repeated slashes, spaces or underscores in this path."
        : undefined,
  }),
  pageRule({
    ...seo,
    id: "seo-main-content-duplicates",
    name: "Identical main content",
    assessment: "heuristic",
    description:
      "Compares normalized main text of at least 40 words across distinct, indexable pages with no differing canonical.",
    whyItMatters: "Two identical landing pages may compete for the same search intent.",
    fix: "Review duplicate destinations. Consolidate genuine duplicates or give each a unique purpose.",
    shopify:
      "Check repeated section content and shared templates before changing visibility or redirects.",
    docsUrl: canonicalDocs,
    check: (page, _ctx, pages) => {
      if (!page.signals?.mainDigest || !primary(page)) return null;
      const other = pages.filter(
        (p) => p.finalUrl !== page.finalUrl && p.signals?.mainDigest && primary(p),
      );
      if (!other.length) return null;
      const copies = other.filter((p) => p.signals?.mainDigest === page.signals?.mainDigest);
      if (copies.length) return `Main text matches ${copies.length} other sampled page(s).`;
    },
  }),
  pageRule({
    ...seo,
    id: "seo-incoming-links",
    name: "Discoverability from other sampled pages",
    assessment: "heuristic",
    severity: "low",
    description:
      "Looks for direct internal links to sampled, indexable product and collection pages. This is not a full orphan-page scan.",
    whyItMatters: "Shoppers may struggle to find products listed only in the sitemap.",
    fix: "Check the complete navigation first, then link important pages from related sections.",
    shopify: "Review collection membership, featured products and menu destinations.",
    docsUrl: google + "crawling-indexing/links-crawlable",
    check: (page, _ctx, pages) => {
      if (!["collection", "product"].includes(page.pageType) || !primary(page) || pages.length < 2)
        return null;
      const found = pages.some(
        (p) =>
          p !== page &&
          p.links.some((link) => link.isInternal && http(link.resolvedUrl) === page.finalUrl),
      );
      if (!found)
        return "No direct incoming link was found in other sampled HTML. Check the wider site before changing menus.";
    },
  }),
  pageRule({
    ...seo,
    id: "seo-fragment-targets",
    name: "In-page jump targets",
    assessment: "heuristic",
    severity: "low",
    description:
      "Resolves local fragment links against IDs and named anchors, ignoring placeholders, text fragments and #top.",
    whyItMatters:
      "A broken jump link can prevent someone from reaching sizing details or skipping navigation.",
    fix: "Match each fragment to an existing element ID, including its capitalization. Verify script-created sections manually.",
    shopify: "Check links to size guides, review widgets and dynamically named section IDs.",
    docsUrl: "https://developer.mozilla.org/en-US/docs/Web/URI/Reference/Fragment",
    selector: 'a[href^="#"]',
    check: ({ signals: s }) =>
      !s
        ? UNMEASURED
        : !s.fragments
          ? null
          : s.brokenFragments
            ? `${s.brokenFragments} local fragment link(s) have no matching source target.`
            : undefined,
  }),
  pageRule({
    ...seo,
    id: "seo-json-ld-syntax",
    name: "Malformed JSON-LD scripts",
    severity: "high",
    description:
      "Parses each JSON-LD block as JSON, including empty blocks. Syntax only; no external context is fetched.",
    whyItMatters: "An unreadable script can hide all of its rich search information.",
    fix: "Correct JSON syntax, including escaping strings and removing trailing commas.",
    shopify:
      "Use Liquid's json filter for dynamic values; avoid concatenating unescaped product text.",
    docsUrl: google + "appearance/structured-data/intro-structured-data",
    selector: 'script[type="application/ld+json"]',
    check: ({ signals: s }) =>
      !s
        ? UNMEASURED
        : !s.jsonLdCount
          ? null
          : s.invalidJsonLd
            ? `${s.invalidJsonLd} of ${s.jsonLdCount} JSON-LD scripts did not parse.`
            : undefined,
  }),
  pageRule({
    ...seo,
    id: "seo-breadcrumb-schema",
    name: "Breadcrumb structured data",
    assessment: "recommendation",
    severity: "low",
    description:
      "Checks sampled product and collection JSON-LD for a BreadcrumbList with at least two consecutively ordered positions and labels.",
    whyItMatters: "An ordered path helps explain where products sit in the catalog.",
    fix: "Describe the visible hierarchy with ordered ListItems. Verify the result in a structured data validator.",
    shopify:
      "Review breadcrumb markup in product and collection templates before enabling another schema app.",
    docsUrl: google + "appearance/structured-data/breadcrumb",
    check: (p) => {
      if (!["product", "collection"].includes(p.pageType)) return null;
      const lists = schema(p).nodes.filter((n) => hasType(n, "BreadcrumbList"));
      if (!lists.length) return "No BreadcrumbList found in JSON-LD; check other markup formats.";
      if (
        lists.some((list) => {
          const items = objects(list.itemListElement).sort(
            (a, b) => Number(a.position) - Number(b.position),
          );
          return (
            items.length < 2 ||
            items.some(
              (item, index) =>
                Number(item.position) !== index + 1 || !(item.name || objects(item.item)[0]?.name),
            )
          );
        })
      )
        return "A breadcrumb trail has missing names, fewer than two items or nonconsecutive positions.";
    },
  }),
  pageRule({
    ...seo,
    id: "seo-organization-schema",
    name: "Store identity in structured data",
    assessment: "recommendation",
    severity: "low",
    description:
      "Looks for a named Organization or common store subtype with an absolute URL in home page JSON-LD.",
    whyItMatters:
      "A clear organization identity can help search engines distinguish similarly named shops.",
    fix: "Publish a consistent business name and public homepage URL in an organization entity.",
    shopify: "Verify the brand name and store URL used by the homepage structured data snippet.",
    docsUrl: google + "appearance/structured-data/organization",
    check: (p) => {
      if (p.pageType !== "home") return null;
      const found = schema(p).nodes.some(
        (n) =>
          hasType(
            n,
            "Organization",
            "OnlineStore",
            "OnlineBusiness",
            "Store",
            "LocalBusiness",
            "Corporation",
          ) &&
          typeof n.name === "string" &&
          n.name.trim() &&
          typeof n.url === "string" &&
          http(n.url),
      );
      if (!found)
        return "No supported organization entity with a name and absolute URL found in homepage JSON-LD.";
    },
  }),
];
