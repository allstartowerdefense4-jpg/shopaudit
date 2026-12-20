import { setTimeout as wait } from "node:timers/promises";
import type { AuditOptions } from "@shopaudit/shared";
import { normalizeTargetUrl } from "@shopaudit/shared";
import { safeFetch, type SafeFetchOptions } from "../network/ssrf.js";
import { stripHashAndTracking } from "./linkUrl.js";
import { parseHtmlPage, classifyPageType } from "./parser.js";
import { parseRobotsTxt, type RobotsPolicy } from "./robots.js";
import { fetchSitemapUrls, type SitemapResult } from "./sitemap.js";
import type { ImageAssetCheck, InternalLinkCheck, ParsedPage } from "./types.js";

export interface CrawlOutput {
  targetUrl: string;
  finalUrl: string;
  origin: string;
  robots: RobotsPolicy;
  robotsAllowsHome: boolean;
  sitemap: SitemapResult;
  pages: ParsedPage[];
  internalLinkChecks: InternalLinkCheck[];
  imageAssetChecks: ImageAssetCheck[];
  blockedOrSkippedUrls: Array<{ url: string; reason: string }>;
  durationMs: number;
  pageLimit: number;
}

function isSkippableStorePath(urlStr: string): boolean {
  try {
    const p = new URL(urlStr).pathname.toLowerCase();
    return (
      p.startsWith("/cart") ||
      p.startsWith("/checkout") ||
      p.startsWith("/checkouts") ||
      p.startsWith("/account") ||
      p.startsWith("/admin") ||
      p.startsWith("/cdn/") ||
      p.endsWith(".json") ||
      p.endsWith(".xml") ||
      p.endsWith(".pdf") ||
      p.endsWith(".jpg") ||
      p.endsWith(".jpeg") ||
      p.endsWith(".png") ||
      p.endsWith(".webp") ||
      p.endsWith(".svg")
    );
  } catch {
    return true;
  }
}

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let idx = 0;
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (idx < items.length) {
      const current = idx++;
      results[current] = await worker(items[current]);
    }
  });
  await Promise.all(runners);
  return results;
}

export function resolvePageLimit(options: AuditOptions = {}): number {
  if (options.mode === "deep" && options.authorized !== true) {
    throw new Error("Deep audits require authorization to audit the storefront.");
  }
  const maximum =
    options.mode === "quick"
      ? 5
      : options.mode === "standard"
        ? 25
        : options.mode === "deep"
          ? 100
          : 30;
  if (
    options.maxPages !== undefined &&
    (!Number.isSafeInteger(options.maxPages) || options.maxPages < 1)
  ) {
    throw new Error("Maximum pages must be a positive integer.");
  }
  return Math.min(options.maxPages ?? (options.mode ? maximum : 12), maximum);
}

/**
 * Crawls a public storefront respecting robots.txt, rate limits, concurrency caps,
 * and page limits. Prioritizes representative Shopify page types (home, products, collections, policies).
 */
export async function crawlStorefront(
  rawUrl: string,
  options: AuditOptions = {},
): Promise<CrawlOutput> {
  const started = Date.now();
  const signal = options.signal;
  signal?.throwIfAborted();
  const maxPages = resolvePageLimit(options);
  const requestedConcurrency = options.maxConcurrency ?? 3;
  if (!Number.isSafeInteger(requestedConcurrency) || requestedConcurrency < 1)
    throw new Error("Concurrency must be a positive integer.");
  const maxConcurrency = Math.min(requestedConcurrency, 5);
  const timeoutMs = options.requestTimeoutMs ?? 12_000;
  const respectRobotsTxt = true;
  const nextStart = new Map<string, number>();
  async function crawlFetch(url: string, init: SafeFetchOptions) {
    signal?.throwIfAborted();
    const host = new URL(url).hostname.toLowerCase();
    async function once() {
      signal?.throwIfAborted();
      const now = Date.now();
      const reserved = Math.max(now, nextStart.get(host) ?? now);
      nextStart.set(host, reserved + 250);
      if (reserved > now) await wait(reserved - now, undefined, { signal });
      return safeFetch(url, { ...init, signal });
    }
    const first = await once();
    if (first.status !== 429 && first.status !== 503) return first;
    const retryAfter = first.headers["retry-after"];
    if (first.status === 429 && !retryAfter) return first;
    const requestedMs = retryAfter
      ? /^\d+$/.test(retryAfter)
        ? Number(retryAfter) * 1000
        : Date.parse(retryAfter) - Date.now()
      : 500;
    // When a server asks for a longer wait, stop instead of shortening it.
    if (!Number.isFinite(requestedMs) || requestedMs > 2000) return first;
    await wait(Math.max(requestedMs, 500), undefined, { signal });
    return once();
  }

  const normalized = normalizeTargetUrl(rawUrl);
  const blockedOrSkippedUrls: Array<{ url: string; reason: string }> = [];

  options.onProgress?.({
    stage: "validating",
    message: `Validating ${normalized.origin} and fetching robots.txt`,
  });

  // 1. Fetch robots.txt first
  const robotsUrl = `${normalized.origin}/robots.txt`;
  let robots: RobotsPolicy = parseRobotsTxt("", false);
  try {
    const robotsRes = await crawlFetch(robotsUrl, { timeoutMs, maxBytes: 256_000 });
    if (robotsRes.status >= 200 && robotsRes.status < 300) {
      robots = parseRobotsTxt(robotsRes.body, true);
    }
  } catch (err) {
    signal?.throwIfAborted();
    blockedOrSkippedUrls.push({
      url: robotsUrl,
      reason: `robots.txt fetch failed: ${err instanceof Error ? err.message : String(err)}`,
    });
  }

  const homePath = `${normalized.pathname}${normalized.search}` || "/";
  const robotsAllowsHome = !respectRobotsTxt || robots.allowsPath(homePath);

  if (!robotsAllowsHome) {
    blockedOrSkippedUrls.push({
      url: normalized.toString(),
      reason: "Blocked by robots.txt policy",
    });
    return {
      targetUrl: normalized.toString(),
      finalUrl: normalized.toString(),
      origin: normalized.origin,
      robots,
      robotsAllowsHome: false,
      sitemap: { found: false, urls: [], errors: [] },
      pages: [],
      internalLinkChecks: [],
      imageAssetChecks: [],
      blockedOrSkippedUrls,
      durationMs: Date.now() - started,
      pageLimit: maxPages,
    };
  }

  // 2. Fetch homepage
  options.onProgress?.({
    stage: "crawling",
    message: `Fetching storefront homepage ${normalized.toString()}`,
    completed: 0,
    total: maxPages,
  });

  const homeRes = await crawlFetch(normalized.toString(), {
    timeoutMs,
    userAgent: options.userAgent,
  });
  const contentType = homeRes.headers["content-type"] ?? "";
  if (
    homeRes.status < 200 ||
    homeRes.status >= 300 ||
    !/text\/html|application\/xhtml\+xml/i.test(contentType) ||
    !homeRes.body
  ) {
    throw new Error(
      `The storefront did not return accessible HTML (HTTP ${homeRes.status}). Check that the URL is public and not password-protected.`,
    );
  }
  const homePage = parseHtmlPage(homeRes);
  const finalOrigin = new URL(homePage.finalUrl).origin;
  if (finalOrigin !== normalized.origin) {
    robots = parseRobotsTxt("", false);
    try {
      const canonicalRobots = await crawlFetch(`${finalOrigin}/robots.txt`, {
        timeoutMs,
        maxBytes: 256_000,
        requiredOrigin: finalOrigin,
      });
      if (canonicalRobots.status >= 200 && canonicalRobots.status < 300)
        robots = parseRobotsTxt(canonicalRobots.body, true);
    } catch {
      signal?.throwIfAborted();
      blockedOrSkippedUrls.push({
        url: `${finalOrigin}/robots.txt`,
        reason: "Could not read canonical host robots.txt",
      });
    }
    const final = new URL(homePage.finalUrl);
    if (!robots.allowsPath(final.pathname + final.search)) {
      blockedOrSkippedUrls.push({
        url: final.href,
        reason: "Blocked by canonical host robots.txt policy",
      });
      return {
        targetUrl: normalized.href,
        finalUrl: final.href,
        origin: finalOrigin,
        robots,
        robotsAllowsHome: false,
        sitemap: { found: false, urls: [], errors: [] },
        pages: [],
        internalLinkChecks: [],
        imageAssetChecks: [],
        blockedOrSkippedUrls,
        durationMs: Date.now() - started,
        pageLimit: maxPages,
      };
    }
  }

  // 3. Fetch sitemap.xml
  const sitemapCandidates = [
    ...robots.sitemaps.filter((s) => {
      try {
        return new URL(s).origin === finalOrigin;
      } catch {
        return false;
      }
    }),
    `${finalOrigin}/sitemap.xml`,
  ];
  options.onProgress?.({
    stage: "sitemap",
    message: "Reading the public sitemap and discovering representative pages",
  });
  const sitemap = await fetchSitemapUrls(
    [...new Set(sitemapCandidates)],
    timeoutMs,
    maxPages > 30 ? 12 : 4,
    Math.max(200, maxPages * 8),
    signal,
  );

  // 4. Build diverse candidate queue (products, collections, policies, pages)
  const visited = new Set<string>([stripHashAndTracking(homePage.finalUrl)]);
  const pages: ParsedPage[] = [homePage];

  const candidatePool: string[] = [];
  for (const link of homePage.links) {
    if (link.isInternal) {
      candidatePool.push(stripHashAndTracking(link.resolvedUrl));
    }
  }
  for (const smUrl of sitemap.urls) {
    try {
      const u = new URL(smUrl);
      if (u.origin === finalOrigin) {
        candidatePool.push(stripHashAndTracking(smUrl));
      }
    } catch {
      // ignore invalid URL in sitemap
    }
  }

  // Also check common Shopify policy routes if not already discovered
  const commonPolicies = [
    `${finalOrigin}/policies/privacy-policy`,
    `${finalOrigin}/policies/refund-policy`,
    `${finalOrigin}/policies/terms-of-service`,
    `${finalOrigin}/policies/shipping-policy`,
  ];
  candidatePool.push(...commonPolicies);

  const uniqueCandidates = Array.from(new Set(candidatePool)).filter((u) => {
    if (visited.has(u)) return false;
    if (isSkippableStorePath(u)) return false;
    try {
      const parsed = new URL(u);
      if (parsed.origin !== finalOrigin) return false;
      if (respectRobotsTxt && !robots.allowsPath(`${parsed.pathname}${parsed.search}`)) {
        blockedOrSkippedUrls.push({ url: u, reason: "Disallowed by robots.txt" });
        return false;
      }
      return true;
    } catch {
      return false;
    }
  });

  // Prioritize up to 4 products, 3 collections, 2 policies, and general pages
  const buckets = {
    product: uniqueCandidates
      .filter((u) => classifyPageType(u) === "product")
      .slice(0, Math.max(4, Math.ceil(maxPages * 0.5))),
    collection: uniqueCandidates
      .filter((u) => classifyPageType(u) === "collection")
      .slice(0, Math.max(3, Math.ceil(maxPages * 0.3))),
    policy: uniqueCandidates
      .filter((u) => classifyPageType(u) === "policy")
      .slice(0, Math.max(3, Math.ceil(maxPages * 0.3))),
    other: uniqueCandidates.filter((u) => {
      const t = classifyPageType(u);
      return t === "page" || t === "other";
    }),
  };

  const selectedQueue: string[] = [];
  const groupList = [buckets.product, buckets.collection, buckets.policy, buckets.other];
  let round = 0;
  while (selectedQueue.length + 1 < maxPages) {
    let addedInRound = false;
    for (const group of groupList) {
      if (selectedQueue.length + 1 >= maxPages) break;
      const candidate = group[round];
      if (candidate && !selectedQueue.includes(candidate)) {
        selectedQueue.push(candidate);
        addedInRound = true;
      }
    }
    if (!addedInRound) break;
    round += 1;
  }

  // 5. Crawl selected pages with bounded concurrency and gentle spacing
  const sampledResponses = new Map<string, Pick<InternalLinkCheck, "status" | "finalUrl">>();
  let crawledCount = 1;
  const sampled = await mapWithConcurrency(selectedQueue, maxConcurrency, async (target) => {
    signal?.throwIfAborted();
    if (visited.has(target)) return;
    visited.add(target);
    try {
      const res = await crawlFetch(target, {
        timeoutMs,
        userAgent: options.userAgent,
        requiredOrigin: finalOrigin,
      });
      sampledResponses.set(target, { status: res.status, finalUrl: res.finalUrl });
      const contentType = res.headers["content-type"] ?? "";
      if (!contentType.includes("text/html") && !contentType.includes("application/xhtml")) {
        blockedOrSkippedUrls.push({ url: target, reason: `Non-HTML content-type: ${contentType}` });
        return;
      }
      if (res.status >= 200 && res.status < 400 && res.body.length > 0) {
        return parseHtmlPage(res);
      } else {
        blockedOrSkippedUrls.push({ url: target, reason: `HTTP ${res.status}` });
      }
    } catch (err) {
      signal?.throwIfAborted();
      blockedOrSkippedUrls.push({
        url: target,
        reason: err instanceof Error ? err.message : String(err),
      });
    } finally {
      crawledCount += 1;
      options.onProgress?.({
        stage: "crawling",
        message: `Crawled ${Math.min(crawledCount, maxPages)} of ${selectedQueue.length + 1} pages`,
        completed: crawledCount,
        total: selectedQueue.length + 1,
      });
    }
  });

  const finalUrls = new Set([stripHashAndTracking(homePage.finalUrl)]);
  for (const page of sampled) {
    if (!page) continue;
    const key = stripHashAndTracking(page.finalUrl);
    if (finalUrls.has(key)) continue;
    finalUrls.add(key);
    pages.push(page);
  }
  options.onProgress?.({
    stage: "assets",
    message: "Checking a bounded sample of internal links and image resources",
  });
  // 6. Reuse bounded GETs only for actual links, not guesses or sitemap-only URLs.
  // Probe at most 25 additional distinct links. A failed GET is still visited.
  const sampledLinks = new Map<string, InternalLinkCheck>();
  const linkTargets = new Map<string, string>();
  for (const page of pages) {
    for (const link of page.links) {
      if (!link.isInternal) continue;
      const clean = stripHashAndTracking(link.resolvedUrl);
      if (visited.has(clean)) {
        const observed = sampledResponses.get(clean);
        if (observed && !sampledLinks.has(clean))
          sampledLinks.set(clean, { url: clean, sourcePageUrl: page.finalUrl, ...observed });
        continue;
      }
      try {
        const p = new URL(clean);
        if (respectRobotsTxt && !robots.allowsPath(`${p.pathname}${p.search}`)) continue;
      } catch {
        continue;
      }
      if (!linkTargets.has(clean) && linkTargets.size < 25) {
        linkTargets.set(clean, page.finalUrl);
      }
    }
  }

  const internalLinkChecks = await mapWithConcurrency(
    Array.from(linkTargets.entries()),
    maxConcurrency,
    async ([url, sourcePageUrl]): Promise<InternalLinkCheck> => {
      try {
        let res = await crawlFetch(url, {
          method: "HEAD",
          timeoutMs: Math.min(timeoutMs, 8000),
          requiredOrigin: finalOrigin,
        });
        if (res.status === 405 || res.status === 501) {
          res = await crawlFetch(url, {
            method: "GET",
            requiredOrigin: finalOrigin,
            timeoutMs: Math.min(timeoutMs, 8000),
            maxBytes: 64_000,
          });
        }
        return { url, sourcePageUrl, status: res.status, finalUrl: res.finalUrl };
      } catch (err) {
        signal?.throwIfAborted();
        return {
          url,
          sourcePageUrl,
          status: null,
          error: err instanceof Error ? err.message : String(err),
        };
      }
    },
  );

  // 7. Bounded image asset size & format sampling (up to 15 unique images)
  const imageSamples = new Map<string, string>();
  for (const page of pages) {
    for (const img of page.images) {
      if (!imageSamples.has(img.resolvedUrl) && imageSamples.size < 15) {
        imageSamples.set(img.resolvedUrl, page.finalUrl);
      }
    }
  }

  const imageAssetChecks = await mapWithConcurrency(
    Array.from(imageSamples.entries()),
    maxConcurrency,
    async ([url, pageUrl]): Promise<ImageAssetCheck> => {
      try {
        const res = await crawlFetch(url, {
          method: "HEAD",
          timeoutMs: Math.min(timeoutMs, 8000),
          headers: {
            accept: "image/avif,image/webp,image/png,image/jpeg,*/*;q=0.8",
          },
        });
        const len = res.headers["content-length"] ? Number(res.headers["content-length"]) : null;
        return {
          url,
          pageUrl,
          contentType: res.headers["content-type"] ?? null,
          byteLength: len !== null && Number.isFinite(len) ? len : null,
          status: res.status,
        };
      } catch (err) {
        signal?.throwIfAborted();
        return {
          url,
          pageUrl,
          contentType: null,
          byteLength: null,
          status: null,
          error: err instanceof Error ? err.message : String(err),
        };
      }
    },
  );

  return {
    targetUrl: normalized.toString(),
    finalUrl: homePage.finalUrl,
    origin: finalOrigin,
    robots,
    robotsAllowsHome: true,
    sitemap,
    pages,
    internalLinkChecks: [...sampledLinks.values(), ...internalLinkChecks],
    imageAssetChecks,
    blockedOrSkippedUrls,
    durationMs: Date.now() - started,
    pageLimit: maxPages,
  };
}
