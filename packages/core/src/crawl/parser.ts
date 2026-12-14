import { createHash } from "node:crypto";
import * as cheerio from "cheerio";
import type { PageType } from "@shopaudit/shared";
import type { SafeFetchResponse } from "../network/ssrf.js";
import type {
  FormControlInfo,
  HeadingInfo,
  HtmlSignals,
  ImageInfo,
  LinkInfo,
  ParsedPage,
  ScriptInfo,
  StylesheetInfo,
} from "./types.js";

export function classifyPageType(urlStr: string): PageType {
  try {
    const u = new URL(urlStr);
    const p =
      u.pathname
        .toLowerCase()
        .replace(/\/+$/, "")
        .replace(
          /^\/[a-z]{2}(?:-[a-z]{2})?(?=\/(?:products|collections|pages|policies)\/|$)/,
          "",
        ) || "/";
    if (p === "/") return "home";
    if (p.includes("/products/")) return "product";
    if (/^\/collections(?:\/|$)/.test(p)) return "collection";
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
    const url = new URL(trimmed, base);
    return /^https?:$/.test(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

function inspectHtml($: cheerio.CheerioAPI, baseUrl: string) {
  const byId = new Map<string, string>();
  const ids = new Set<string>();
  let duplicateIds = 0;
  $("[id]").each((_, el) => {
    const id = $(el).attr("id");
    if (!id) return;
    if (ids.has(id)) duplicateIds++;
    ids.add(id);
  });
  // Resolve only referenced names. Caching every element's text multiplies memory
  // use for nested markup. Never build CSS selectors from untrusted IDs.
  const references = new Set<string>();
  $("[aria-labelledby]").each((_, el) => {
    for (const id of ($(el).attr("aria-labelledby") || "").split(/\s+/)) references.add(id);
  });
  $("[id]").each((_, el) => {
    const id = $(el).attr("id");
    if (id && references.has(id)) byId.set(id, $(el).text().trim());
  });
  const hasReferenceName = (raw?: string) =>
    !!raw
      ?.trim()
      .split(/\s+/)
      .some((id) => byId.get(id));
  const hasName = (el: (typeof anchors)[number]) => {
    const node = $(el);
    return Boolean(
      node.attr("aria-label")?.trim() ||
      hasReferenceName(node.attr("aria-labelledby")) ||
      node.attr("title")?.trim() ||
      node.text().trim() ||
      node
        .find("img[alt], svg[aria-label]")
        .toArray()
        .some((child) => $(child).attr("alt")?.trim() || $(child).attr("aria-label")?.trim()),
    );
  };
  const visible = (selector: string) =>
    $(selector)
      .toArray()
      .filter((el) => !$(el).closest('[hidden], [inert], [aria-hidden="true"], template').length);
  const anchors = visible("a[href]");
  const buttons = visible('button, [role="button"], input[type="button"], input[type="image"]');
  const frames = visible("iframe");
  const tables = visible('table:not([role="presentation"]):not([role="none"])').filter(
    (el) => $(el).find("td").length > 0,
  );
  const fontPreloads = $('link[rel~="preload" i][as="font" i]').toArray();
  const fragments = anchors
    .map((el) => $(el).attr("href") ?? "")
    .filter((value) => /^#[^!#]/.test(value) && !value.includes(":~:") && !/^#top$/i.test(value));
  const names = new Set(
    $("a[name]")
      .toArray()
      .map((el) => $(el).attr("name")),
  );
  const brokenFragments = fragments.filter((value) => {
    try {
      const id = decodeURIComponent(value.slice(1));
      return !ids.has(id) && !names.has(id);
    } catch {
      return true;
    }
  }).length;
  let ariaReferences = 0,
    brokenAriaReferences = 0,
    ariaStates = 0,
    invalidAriaStates = 0;
  for (const attr of [
    "aria-labelledby",
    "aria-describedby",
    "aria-controls",
    "aria-owns",
    "aria-activedescendant",
  ]) {
    $(`[${attr}]`).each((_, el) => {
      ariaReferences++;
      const value = $(el).attr(attr)?.trim();
      if (!value || value.split(/\s+/).some((id) => !ids.has(id))) brokenAriaReferences++;
    });
  }
  for (const attr of [
    "aria-expanded",
    "aria-hidden",
    "aria-selected",
    "aria-disabled",
    "aria-required",
    "aria-busy",
    "aria-checked",
    "aria-pressed",
  ]) {
    $(`[${attr}]`).each((_, el) => {
      ariaStates++;
      const value = $(el).attr(attr)?.trim().toLowerCase() ?? "";
      const mixed = (attr === "aria-checked" || attr === "aria-pressed") && value === "mixed";
      if (!mixed && !["true", "false", "undefined"].includes(value)) invalidAriaStates++;
    });
  }
  const internalPath = (href: string | undefined) => {
    const url = safeResolveUrl(href, baseUrl);
    if (!url) return "";
    const target = new URL(url);
    return target.origin === new URL(baseUrl).origin ? target.pathname : "";
  };
  const routes = anchors.map((el) => internalPath($(el).attr("href")));
  const forms = $("form[action]").toArray();
  const actions = forms.map((el) => internalPath($(el).attr("action")));
  const addForms = forms.filter((_, index) => /\/cart\/add(?:\.js)?\/?$/i.test(actions[index]));
  const signals: HtmlSignals = {
    elementCount: $("*").length,
    titleCount: $("head > title").length,
    descriptionCount: $('head meta[name="description" i]').length,
    canonicalTargets: $('head link[rel~="canonical" i]')
      .toArray()
      .map((el) => $(el).attr("href")?.trim() ?? ""),
    jsonLdCount: 0,
    invalidJsonLd: 0,
    duplicateIds,
    ariaReferences,
    brokenAriaReferences,
    ariaStates,
    invalidAriaStates,
    anchors: anchors.length,
    unnamedLinks: anchors.filter((el) => !hasName(el)).length,
    buttons: buttons.length,
    unnamedButtons: buttons.filter(
      (el) =>
        !hasName(el) &&
        !(
          $(el).is("input") &&
          ($(el).attr("type") === "image" ? $(el).attr("alt") : $(el).attr("value"))?.trim()
        ),
    ).length,
    frames: frames.length,
    untitledFrames: frames.filter(
      (el) =>
        !$(el).attr("title")?.trim() &&
        !$(el).attr("aria-label")?.trim() &&
        !hasReferenceName($(el).attr("aria-labelledby")),
    ).length,
    tables: tables.length,
    tablesWithoutHeaders: tables.filter(
      (el) => !$(el).find('th, [role="columnheader"], [role="rowheader"]').length,
    ).length,
    fragments: fragments.length,
    brokenFragments,
    fontPreloads: fontPreloads.length,
    badFontPreloads: fontPreloads.filter(
      (el) =>
        $(el).attr("crossorigin") === undefined ||
        $(el).attr("crossorigin")?.toLowerCase() === "use-credentials",
    ).length,
    collectionDescription: !!$(
      '[class*="collection-hero__description"], [class*="collection__description"], [class*="collection-description"], [data-collection-description]',
    )
      .text()
      .trim(),
    breadcrumbs: !!$(
      '[aria-label*="breadcrumb" i], [class*="breadcrumb" i], [itemtype$="/BreadcrumbList"]',
    ).find("a[href]").length,
    search:
      [...routes, ...actions].some((path) => /\/search\/?$/i.test(path)) ||
      !!$('input[type="search"], [role="search"]').length,
    cart:
      routes.some((path) => /\/cart\/?$/i.test(path)) ||
      !!$('[aria-controls*="cart" i], cart-drawer, [data-cart-toggle]').length,
    contact:
      routes.some((path) => /\/(?:contact(?:-us)?|support|nous-joindre)\/?$/i.test(path)) ||
      !!$('a[href^="mailto:" i], a[href^="tel:" i], form input[name="form_type"][value="contact"]')
        .length,
    variantControls: addForms.length,
    missingVariantIds: addForms.filter((el) => {
      const formId = $(el).attr("id");
      const controls = $(el).find('[name="id"]').toArray();
      if (formId)
        controls.push(
          ...$('[name="id"][form]')
            .toArray()
            .filter((control) => $(control).attr("form") === formId),
        );
      return !controls.some((node) =>
        node.tagName === "select"
          ? $(node)
              .find("option[value]")
              .toArray()
              .some((item) => !!$(item).attr("value")?.trim())
          : !!$(node).attr("value")?.trim(),
      );
    }).length,
  };
  return { signals, hasName, hasReferenceName };
}

export function parseHtmlPage(response: SafeFetchResponse): ParsedPage {
  const $ = cheerio.load(response.body);
  const baseUrl = response.finalUrl;
  const pageOrigin = new URL(baseUrl).origin;
  const pageType = classifyPageType(baseUrl);

  const { signals, hasName, hasReferenceName } = inspectHtml($, baseUrl);
  const lang = $("html").attr("lang")?.trim() || null;
  const viewport = $('meta[name="viewport"]').attr("content")?.trim() || null;
  const title = $("head > title").first().text().replace(/\s+/g, " ").trim() || null;
  const metaDescription =
    $('head meta[name="description" i]').attr("content")?.replace(/\s+/g, " ").trim() || null;
  const canonical = signals.canonicalTargets[0] || null;
  const robotsMeta =
    $('head meta[name="robots" i]')
      .toArray()
      .map((el) => $(el).attr("content")?.trim())
      .filter(Boolean)
      .join(", ") || null;

  const openGraph: Record<string, string> = {};
  $('meta[property^="og:"]').each((_, el) => {
    const prop = $(el).attr("property")?.trim().toLowerCase();
    const content = $(el).attr("content")?.trim();
    if (prop && content && !(prop in openGraph)) openGraph[prop] = content;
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
    const rawSrc = $img.attr("src") || $img.attr("data-src") || $img.attr("data-original") || "";
    const resolved = safeResolveUrl(rawSrc, baseUrl);
    if (!resolved) return;

    const pictureSource = $img
      .closest("picture")
      .find("source[srcset], source[data-srcset]")
      .first();
    const pictureSrcset =
      pictureSource.attr("srcset")?.trim() || pictureSource.attr("data-srcset")?.trim() || null;
    const anchor = $img.closest("a")[0];
    const highPriority = $img.attr("fetchpriority")?.toLowerCase() === "high";
    const altAttr = $img.attr("alt");
    images.push({
      src: rawSrc,
      resolvedUrl: resolved,
      alt: altAttr === undefined ? null : altAttr.trim(),
      loading: $img.attr("loading")?.trim().toLowerCase() || null,
      width: $img.attr("width")?.trim() || null,
      height: $img.attr("height")?.trim() || null,
      srcset: $img.attr("srcset")?.trim() || $img.attr("data-srcset")?.trim() || pictureSrcset,
      inAnchor: !!anchor,
      linkHasName: !!anchor && hasName(anchor),
      isFirstScreenCandidate: idx < 2 || highPriority,
      highPriority,
      sizes: $img.attr("sizes")?.trim() || pictureSource.attr("sizes")?.trim() || null,
      productMedia:
        pageType === "product" &&
        $img.closest(
          '[class*="product__media"], [class*="product-gallery"], media-gallery, [data-product-media], [itemprop="image"]',
        ).length > 0,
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
    const scriptType = $s.attr("type")?.trim().toLowerCase().split(";")[0];
    if (
      scriptType &&
      !/^(?:(?:application|text)\/(?:x-)?(?:java|ecma)script|module)$/.test(scriptType)
    )
      return;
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
      type: scriptType || null,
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
  const labels = new Set(
    $("label[for]")
      .toArray()
      .filter((el) => hasName(el))
      .map((el) => $(el).attr("for")?.trim()),
  );
  $("input, select, textarea").each((_, el) => {
    const $el = $(el);
    const tag = el.tagName?.toLowerCase() ?? "input";
    const type = tag === "input" ? ($el.attr("type") || "text").toLowerCase() : tag;
    if (tag === "input" && ["hidden", "submit", "button", "reset", "image"].includes(type)) {
      return;
    }
    const id = $el.attr("id")?.trim() || null;
    if ($el.closest("[hidden], [inert], template").length) return;
    const hasLabelFor = !!id && labels.has(id);
    const label = $el.closest("label")[0];
    const wrappedInLabel =
      !!label && hasName(label) && (!$(label).attr("for") || $(label).attr("for") === id);
    formControls.push({
      tag,
      type,
      id,
      name: $el.attr("name")?.trim() || null,
      hasLabelFor,
      wrappedInLabel,
      ariaLabel: $el.attr("aria-label")?.trim() || null,
      ariaLabelledBy: hasReferenceName($el.attr("aria-labelledby"))
        ? $el.attr("aria-labelledby")!.trim()
        : null,
      placeholder: $el.attr("placeholder")?.trim() || null,
      title: $el.attr("title")?.trim() || null,
    });
  });

  const jsonLdObjects: Array<Record<string, unknown>> = [];
  $('script[type="application/ld+json" i]').each((_, el) => {
    signals.jsonLdCount++;
    const rawJson = $(el).html()?.trim() ?? "";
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
      signals.invalidJsonLd++;
    }
  });

  // Extract main text word count (removing nav/footer/script/style)
  // The source string remains intact for existing callers; reuse this DOM
  // after extracting all head, control and structured data observations.
  const $clone = $;
  $clone("script, style, noscript, svg, template, nav, footer, [hidden], [inert]").remove();
  const mainEl = $clone("main, [role='main']").first();
  const bodySource = mainEl.length > 0 ? mainEl.text() : $clone("body").text();
  const mainWordCount = countWords(bodySource);
  signals.mainHeading = (mainEl.length ? mainEl : $clone("body"))
    .find("h1")
    .first()
    .text()
    .replace(/\s+/g, " ")
    .trim();
  if (mainEl.length && mainWordCount >= 40) {
    signals.mainDigest = createHash("sha256")
      .update(bodySource.trim().replace(/\s+/g, " ").toLowerCase())
      .digest("hex");
  }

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
    signals,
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
  const words = text
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0);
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
