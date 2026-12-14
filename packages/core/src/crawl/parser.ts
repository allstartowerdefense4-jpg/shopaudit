import * as cheerio from "cheerio";
import type { PageType } from "@shopaudit/shared";
import type { SafeFetchResponse } from "../network/ssrf.js";
import type {
  FormControlInfo,
  HeadingInfo,
  ImageInfo,
  LinkInfo,
  ParsedPage,
  ScriptInfo,
  StylesheetInfo,
} from "./types.js";

export function classifyPageType(urlStr: string): PageType {
  try {
    const u = new URL(urlStr);
    const p = u.pathname.toLowerCase().replace(/\/+$/, "") || "/";
    if (p === "/") return "home";
    if (p.includes("/products/")) return "product";
    if (p.includes("/collections")) return "collection";
    if (
      p.startsWith("/policies/") ||
      /\/pages\/.*(privacy|refund|return|terms|shipping|cookie)/.test(p)
    ) {
      return "policy";
    }
    if (p.startsWith("/pages/")) return "page";
    return "other";
  } catch {
    return "other";
  }
}

function safeResolveUrl(raw: string | undefined, base: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (
    !trimmed ||
    trimmed.startsWith("data:") ||
    trimmed.startsWith("javascript:") ||
    trimmed.startsWith("mailto:") ||
    trimmed.startsWith("tel:") ||
    trimmed.startsWith("#")
  ) {
    return null;
  }
  try {
    return new URL(trimmed, base).toString();
  } catch {
    return null;
  }
}

export function parseHtmlPage(response: SafeFetchResponse): ParsedPage {
  const $ = cheerio.load(response.body);
  const baseUrl = response.finalUrl;
  const pageOrigin = new URL(baseUrl).origin;
  const pageType = classifyPageType(baseUrl);

  const lang = $("html").attr("lang")?.trim() || null;
  const viewport = $('meta[name="viewport"]').attr("content")?.trim() || null;
  const title = $("head > title").first().text().replace(/\s+/g, " ").trim() || null;
  const metaDescription =
    $('meta[name="description"]').attr("content")?.replace(/\s+/g, " ").trim() || null;
  const canonical = $('link[rel="canonical"]').attr("href")?.trim() || null;
  const robotsMeta = $('meta[name="robots"]').attr("content")?.trim() || null;

  const openGraph: Record<string, string> = {};
  $('meta[property^="og:"]').each((_, el) => {
    const prop = $(el).attr("property")?.trim();
    const content = $(el).attr("content")?.trim();
    if (prop && content) openGraph[prop] = content;
  });

  const twitterCard: Record<string, string> = {};
  $("head meta").each((_, el) => {
    const key = ($(el).attr("name") || $(el).attr("property"))?.trim().toLowerCase();
    const value = $(el).attr("content")?.trim();
    if (key?.startsWith("twitter:") && value && !(key in twitterCard)) twitterCard[key] = value;
  });

  const favicons: string[] = [];
  const hreflangAlternates: ParsedPage["hreflangAlternates"] = [];
  $("head link[rel]").each((_, el) => {
    const rel = ($(el).attr("rel") ?? "").trim().toLowerCase().split(/\s+/);
    const href = $(el).attr("href")?.trim() ?? "";
    if (rel.includes("icon")) favicons.push(href);
    const locale = $(el).attr("hreflang");
    if (rel.includes("alternate") && locale !== undefined) {
      hreflangAlternates.push({ locale: locale.trim(), href });
    }
  });

  const headings: HeadingInfo[] = [];
  $("h1, h2, h3, h4, h5, h6").each((_, el) => {
    const tagName = el.tagName?.toLowerCase() ?? "";
    const level = Number(tagName.slice(1));
    const text = $(el).text().replace(/\s+/g, " ").trim();
    if (level >= 1 && level <= 6) {
      headings.push({ level, text });
    }
  });

  const hasMainLandmark = $("main, [role='main']").length > 0;
  const hasNavLandmark = $("nav, [role='navigation']").length > 0;
  const hasFooterLandmark = $("footer, [role='contentinfo']").length > 0;

  const images: ImageInfo[] = [];
  $("img").each((idx, el) => {
    const $img = $(el);
    const rawSrc =
      $img.attr("src") || $img.attr("data-src") || $img.attr("data-original") || "";
    const resolved = safeResolveUrl(rawSrc, baseUrl);
    if (!resolved) return;

    const pictureSrcset = $img
      .closest("picture")
      .find("source[srcset], source[data-srcset]")
      .first()
      .attr("srcset")
      ?.trim() || null;
    const altAttr = $img.attr("alt");
    images.push({
      src: rawSrc,
      resolvedUrl: resolved,
      alt: altAttr === undefined ? null : altAttr.trim(),
      loading: $img.attr("loading")?.trim().toLowerCase() || null,
      width: $img.attr("width")?.trim() || null,
      height: $img.attr("height")?.trim() || null,
      srcset:
        $img.attr("srcset")?.trim() ||
        $img.attr("data-srcset")?.trim() ||
        pictureSrcset,
      inAnchor: $img.closest("a").length > 0,
      isFirstScreenCandidate: idx < 2,
    });
  });

  const links: LinkInfo[] = [];
  $("a[href]").each((_, el) => {
    const $a = $(el);
    const href = $a.attr("href") || "";
    const resolved = safeResolveUrl(href, baseUrl);
    if (!resolved) return;
    let isInternal: boolean;
    try {
      const linkUrl = new URL(resolved);
      if (linkUrl.protocol !== "http:" && linkUrl.protocol !== "https:") return;
      isInternal = linkUrl.origin === pageOrigin;
    } catch {
      return;
    }
    links.push({
      href,
      resolvedUrl: resolved,
      text: $a.text().replace(/\s+/g, " ").trim(),
      isInternal,
      rel: $a.attr("rel")?.trim() || null,
    });
  });

  const scripts: ScriptInfo[] = [];
  $("script").each((_, el) => {
    const $s = $(el);
    const src = $s.attr("src")?.trim() || null;
    if (!src) return;
    const resolved = safeResolveUrl(src, baseUrl);
    let origin: string | null = null;
    let isThirdParty = false;
    if (resolved) {
      try {
        origin = new URL(resolved).origin;
        isThirdParty = origin !== pageOrigin && !origin.endsWith(".shopifycdn.com");
      } catch {
        origin = null;
      }
    }
    scripts.push({
      src,
      resolvedUrl: resolved,
      inHead: $s.parents("head").length > 0,
      async: $s.attr("async") !== undefined,
      defer: $s.attr("defer") !== undefined,
      type: $s.attr("type")?.trim() || null,
      isThirdParty,
      origin,
    });
  });

  const stylesheets: StylesheetInfo[] = [];
  $('link[rel="stylesheet"]').each((_, el) => {
    const $l = $(el);
    const href = $l.attr("href")?.trim();
    if (!href) return;
    const resolved = safeResolveUrl(href, baseUrl);
    if (!resolved) return;
    stylesheets.push({
      href,
      resolvedUrl: resolved,
      media: $l.attr("media")?.trim() || null,
      inHead: $l.parents("head").length > 0,
    });
  });

  const formControls: FormControlInfo[] = [];
  $("input, select, textarea").each((_, el) => {
    const $el = $(el);
    const tag = el.tagName?.toLowerCase() ?? "input";
    const type =
      tag === "input" ? ($el.attr("type") || "text").toLowerCase() : tag;
    if (
      tag === "input" &&
      ["hidden", "submit", "button", "reset", "image"].includes(type)
    ) {
      return;
    }
    const id = $el.attr("id")?.trim() || null;
    const hasLabelFor = id
      ? $("label[for]")
          .toArray()
          .some((lbl) => $(lbl).attr("for")?.trim() === id)
      : false;
    const wrappedInLabel = $el.closest("label").length > 0;
    formControls.push({
      tag,
      type,
      id,
      name: $el.attr("name")?.trim() || null,
      hasLabelFor,
      wrappedInLabel,
      ariaLabel: $el.attr("aria-label")?.trim() || null,
      ariaLabelledBy: $el.attr("aria-labelledby")?.trim() || null,
      placeholder: $el.attr("placeholder")?.trim() || null,
      title: $el.attr("title")?.trim() || null,
    });
  });

  const jsonLdObjects: Array<Record<string, unknown>> = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    const rawJson = $(el).html()?.trim();
    if (!rawJson) return;
    try {
      const parsed = JSON.parse(rawJson);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item && typeof item === "object") {
            jsonLdObjects.push(item as Record<string, unknown>);
          }
        }
      } else if (parsed && typeof parsed === "object") {
        jsonLdObjects.push(parsed as Record<string, unknown>);
      }
    } catch {
      // Malformed JSON-LD is intentionally ignored here and can be flagged by schema rules
    }
  });

  // Extract main text word count (removing nav/footer/script/style)
  const $clone = cheerio.load(response.body);
  $clone("script, style, noscript, svg").remove();
  const mainEl = $clone("main, [role='main']").first();
  const bodySource = mainEl.length > 0 ? mainEl.text() : $clone("body").text();
  const mainWordCount = countWords(bodySource);

  let productDescriptionWordCount: number | null = null;
  let productDescriptionText: string | null = null;
  if (pageType === "product") {
    const descCandidates = [
      "[class*='product-single__description']",
      "[class*='product__description']",
      "[class*='product-description']",
      "[data-product-description]",
      ".product-description",
      "#ProductDescription",
      "[itemprop='description']",
    ];
    let descText = "";
    for (const sel of descCandidates) {
      const match = $clone(sel).first().text().replace(/\s+/g, " ").trim();
      if (match.length > descText.length) {
        descText = match;
      }
    }
    if (!descText) {
      // Fallback: check JSON-LD Product.description
      for (const obj of jsonLdObjects) {
        const desc = extractJsonLdProductDescription(obj);
        if (desc && desc.length > descText.length) {
          descText = desc;
        }
      }
    }
    productDescriptionText = descText || null;
    productDescriptionWordCount = descText ? countWords(descText) : 0;
  }

  return {
    url: response.url,
    finalUrl: response.finalUrl,
    pageType,
    statusCode: response.status,
    headers: response.headers,
    loadTimeMs: response.durationMs,
    htmlBytes: response.byteLength,
    html: response.body,
    lang,
    viewport,
    title,
    metaDescription,
    canonical,
    robotsMeta,
    openGraph,
    twitterCard,
    favicons,
    hreflangAlternates,
    headings,
    hasMainLandmark,
    hasNavLandmark,
    hasFooterLandmark,
    images,
    links,
    scripts,
    stylesheets,
    formControls,
    jsonLdObjects,
    mainWordCount,
    productDescriptionWordCount,
    productDescriptionText,
  };
}

function countWords(text: string): number {
  const words = text.trim().split(/\s+/).filter((w) => w.length > 0);
  return words.length;
}

function extractJsonLdProductDescription(obj: Record<string, unknown>): string | null {
  const typeVal = obj["@type"];
  const isProduct =
    typeVal === "Product" || (Array.isArray(typeVal) && typeVal.includes("Product"));
  if (isProduct && typeof obj.description === "string") {
    return obj.description.replace(/\s+/g, " ").trim();
  }
  if (Array.isArray(obj["@graph"])) {
    for (const node of obj["@graph"]) {
      if (node && typeof node === "object") {
        const found = extractJsonLdProductDescription(node as Record<string, unknown>);
        if (found) return found;
      }
    }
  }
  return null;
}
