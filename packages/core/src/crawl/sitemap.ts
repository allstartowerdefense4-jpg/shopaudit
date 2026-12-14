import * as cheerio from "cheerio";
import { safeFetch } from "../network/ssrf.js";

export interface SitemapResult {
  found: boolean;
  sitemapUrl?: string;
  urls: string[];
  errors: string[];
}

/**
 * Fetches and parses XML sitemaps (including sitemap indexes such as Shopify's /sitemap.xml).
 * Bounded to avoid excessive network calls.
 */
export async function fetchSitemapUrls(
  candidateUrls: string[],
  timeoutMs = 10_000,
  maxChildSitemaps = 4,
  maxUrls = 200,
): Promise<SitemapResult> {
  const errors: string[] = [];
  const collected: string[] = [];

  for (const candidate of candidateUrls) {
    try {
      const res = await safeFetch(candidate, { timeoutMs, maxBytes: 1_500_000 });
      if (res.status < 200 || res.status >= 300 || !res.body.includes("<")) {
        continue;
      }

      const $ = cheerio.load(res.body, { xmlMode: true });
      const childSitemaps = $("sitemapindex > sitemap > loc")
        .map((_, el) => $(el).text().trim())
        .get()
        .filter(Boolean);

      if (childSitemaps.length > 0) {
        for (const childUrl of childSitemaps.slice(0, maxChildSitemaps)) {
          if (collected.length >= maxUrls) break;
          try {
            const childRes = await safeFetch(childUrl, { timeoutMs, maxBytes: 1_500_000 });
            if (childRes.status >= 200 && childRes.status < 300) {
              const $child = cheerio.load(childRes.body, { xmlMode: true });
              $child("urlset > url > loc").each((_, el) => {
                if (collected.length < maxUrls) {
                  const loc = $child(el).text().trim();
                  if (loc) collected.push(loc);
                }
              });
            }
          } catch (err) {
            errors.push(
              `Failed child sitemap ${childUrl}: ${err instanceof Error ? err.message : String(err)}`,
            );
          }
        }
        return {
          found: true,
          sitemapUrl: res.finalUrl,
          urls: Array.from(new Set(collected)),
          errors,
        };
      }

      $("urlset > url > loc").each((_, el) => {
        if (collected.length < maxUrls) {
          const loc = $(el).text().trim();
          if (loc) collected.push(loc);
        }
      });

      if (collected.length > 0 || res.body.includes("<urlset")) {
        return {
          found: true,
          sitemapUrl: res.finalUrl,
          urls: Array.from(new Set(collected)),
          errors,
        };
      }
    } catch (err) {
      errors.push(
        `Failed sitemap ${candidate}: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  return { found: false, urls: [], errors };
}
