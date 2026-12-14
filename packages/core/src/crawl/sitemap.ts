import * as cheerio from "cheerio";
import { safeFetch } from "../network/ssrf.js";

export interface SitemapResult {
  found: boolean;
  sitemapUrl?: string;
  urls: string[];
  errors: string[];
}

const MAX_SITEMAP_DEPTH = 3;
const MAX_ROOT_CANDIDATES = 4;

/** Reads same-origin sitemap trees under a global fetch and distinct-URL budget. */
export async function fetchSitemapUrls(
  candidateUrls: string[],
  timeoutMs = 10_000,
  maxChildSitemaps = 4,
  maxUrls = 200,
  signal?: AbortSignal,
): Promise<SitemapResult> {
  const errors: string[] = [];

  for (const candidate of candidateUrls.slice(0, MAX_ROOT_CANDIDATES)) {
    signal?.throwIfAborted();
    let root: URL;
    try {
      root = new URL(candidate);
    } catch {
      continue;
    }
    const visited = new Set<string>();
    const urls = new Set<string>();
    let remainingChildren = Math.max(0, Math.min(20, maxChildSitemaps));

    function localUrl(raw: string): string | undefined {
      try {
        const url = new URL(raw);
        if (url.origin !== root.origin || url.username || url.password) return;
        url.hash = "";
        return url.href;
      } catch {
        return;
      }
    }

    async function visit(url: string, depth: number): Promise<string | undefined> {
      signal?.throwIfAborted();
      if (visited.has(url) || urls.size >= maxUrls || depth > MAX_SITEMAP_DEPTH) return;
      if (depth > 0 && remainingChildren-- <= 0) return;
      visited.add(url);

      try {
        const res = await safeFetch(url, {
          timeoutMs,
          signal,
          maxBytes: 1_500_000,
          requiredOrigin: root.origin,
        });
        if (res.status < 200 || res.status >= 300) return;
        const $ = cheerio.load(res.body, { xmlMode: true });
        if ($("urlset").length) {
          for (const element of $("urlset > url > loc").toArray()) {
            if (urls.size >= maxUrls) break;
            const loc = localUrl($(element).text().trim());
            if (loc) urls.add(loc);
          }
          return res.finalUrl;
        }

        if ($("sitemapindex").length) {
          for (const element of $("sitemapindex > sitemap > loc").toArray()) {
            if (remainingChildren <= 0 || urls.size >= maxUrls) break;
            const child = localUrl($(element).text().trim());
            if (child) await visit(child, depth + 1);
          }
          return res.finalUrl;
        }
      } catch {
        signal?.throwIfAborted();
        if (errors.length < 12) errors.push(`Could not read sitemap (${new URL(url).pathname}).`);
      }
    }

    const sitemapUrl = await visit(root.href, 0);
    if (sitemapUrl) return { found: true, sitemapUrl, urls: [...urls], errors };
  }
  return { found: false, urls: [], errors };
}
