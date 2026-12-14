import type { CoreWebVitalsData } from "@shopaudit/shared";
import type { PlaywrightRunResult } from "../crawl/types.js";

/**
 * Queries Google PageSpeed Insights v5 API when an API key is provided,
 * and otherwise falls back to Playwright runtime timings or marks CWV unavailable.
 */
export async function gatherCoreWebVitals(
  targetUrl: string,
  playwright: PlaywrightRunResult,
  pageSpeedApiKey?: string,
): Promise<CoreWebVitalsData> {
  const apiKey = pageSpeedApiKey?.trim() || process.env.PAGESPEED_API_KEY?.trim();

  if (apiKey) {
    try {
      const endpoint = new URL("https://www.googleapis.com/pagespeedonline/v5/runPagespeed");
      endpoint.searchParams.set("url", targetUrl);
      endpoint.searchParams.set("strategy", "mobile");
      endpoint.searchParams.set("category", "performance");
      endpoint.searchParams.set("key", apiKey);

      const res = await fetch(endpoint.toString(), {
        signal: AbortSignal.timeout(20_000),
      });

      if (res.ok) {
        const data = (await res.json()) as {
          lighthouseResult?: {
            categories?: { performance?: { score?: number } };
            audits?: Record<string, { numericValue?: number }>;
          };
        };
        const audits = data.lighthouseResult?.audits;
        const perfScore = data.lighthouseResult?.categories?.performance?.score;
        if (audits) {
          return {
            source: "pagespeed_insights",
            lcpMs: roundOpt(audits["largest-contentful-paint"]?.numericValue),
            cls: audits["cumulative-layout-shift"]?.numericValue !== undefined
              ? Number(audits["cumulative-layout-shift"].numericValue.toFixed(4))
              : undefined,
            fcpMs: roundOpt(audits["first-contentful-paint"]?.numericValue),
            ttfbMs: roundOpt(audits["server-response-time"]?.numericValue),
            speedIndexMs: roundOpt(audits["speed-index"]?.numericValue),
            inpMs: roundOpt(audits["interaction-to-next-paint"]?.numericValue),
            performanceScore:
              typeof perfScore === "number" ? Math.round(perfScore * 100) : undefined,
            note: "Measured via Google PageSpeed Insights (mobile strategy).",
          };
        }
      }
    } catch {
      // Degrade gracefully to Playwright timings below
    }
  }

  const homePw = playwright.metrics[0];
  if (playwright.used && homePw) {
    return {
      source: "playwright_timing",
      lcpMs: homePw.lcpMs ?? undefined,
      cls: homePw.cls ?? undefined,
      fcpMs: homePw.fcpMs ?? undefined,
      ttfbMs: homePw.ttfbMs ?? undefined,
      note:
        "Measured locally via headless Chromium Navigation/Paint/LCP observers (desktop viewport). Provide a Google PageSpeed Insights API key for Lighthouse mobile lab scores and field INP.",
    };
  }

  return {
    source: "unavailable",
    note:
      playwright.skippedReason ??
      "Neither Google PageSpeed Insights API key nor Playwright browser timings were available.",
  };
}

function roundOpt(val: number | undefined): number | undefined {
  return typeof val === "number" && Number.isFinite(val) ? Math.round(val) : undefined;
}
