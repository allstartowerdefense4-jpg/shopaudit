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
  signal?: AbortSignal,
): Promise<CoreWebVitalsData> {
  signal?.throwIfAborted();
  const apiKey = pageSpeedApiKey?.trim() || process.env.PAGESPEED_API_KEY?.trim();

  if (apiKey) {
    try {
      const endpoint = new URL("https://www.googleapis.com/pagespeedonline/v5/runPagespeed");
      endpoint.searchParams.set("url", targetUrl);
      endpoint.searchParams.set("strategy", "mobile");
      endpoint.searchParams.set("category", "performance");
      endpoint.searchParams.set("key", apiKey);

      const res = await fetch(endpoint.toString(), {
        signal: signal
          ? AbortSignal.any([signal, AbortSignal.timeout(20_000)])
          : AbortSignal.timeout(20_000),
      });

      if (res.ok) {
        const data = (await res.json()) as {
          loadingExperience?: { metrics?: Record<string, { percentile?: number }> };
          originLoadingExperience?: { metrics?: Record<string, { percentile?: number }> };
          lighthouseResult?: {
            categories?: { performance?: { score?: number } };
            audits?: Record<string, { numericValue?: number }>;
          };
        };
        type Field = NonNullable<CoreWebVitalsData["field"]>;
        function fieldMetrics(
          scope: Field["scope"],
          metrics?: Record<string, { percentile?: number }>,
        ): Field | undefined {
          const lcpMs = roundOpt(metrics?.LARGEST_CONTENTFUL_PAINT_MS?.percentile);
          const inpMs = roundOpt(metrics?.INTERACTION_TO_NEXT_PAINT?.percentile);
          const clsPercentile = roundOpt(metrics?.CUMULATIVE_LAYOUT_SHIFT_SCORE?.percentile);
          if (lcpMs === undefined && inpMs === undefined && clsPercentile === undefined) return;
          return {
            scope,
            lcpMs,
            inpMs,
            cls: clsPercentile === undefined ? undefined : clsPercentile / 100,
          };
        }
        const field =
          fieldMetrics("page", data.loadingExperience?.metrics) ??
          fieldMetrics("origin", data.originLoadingExperience?.metrics);
        const audits = data.lighthouseResult?.audits;
        const perfScore = data.lighthouseResult?.categories?.performance?.score;
        if (audits) {
          return {
            source: "pagespeed_insights",
            lcpMs: roundOpt(audits["largest-contentful-paint"]?.numericValue),
            cls:
              audits["cumulative-layout-shift"]?.numericValue !== undefined
                ? Number(audits["cumulative-layout-shift"].numericValue.toFixed(4))
                : undefined,
            fcpMs: roundOpt(audits["first-contentful-paint"]?.numericValue),
            ttfbMs: roundOpt(audits["server-response-time"]?.numericValue),
            speedIndexMs: roundOpt(audits["speed-index"]?.numericValue),
            field,
            performanceScore:
              typeof perfScore === "number" ? Math.round(perfScore * 100) : undefined,
            note: "PageSpeed Insights mobile lab results. CrUX field percentiles, when available, are reported separately.",
          };
        }
      }
    } catch {
      signal?.throwIfAborted();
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
      note: "Measured locally via headless Chromium Navigation/Paint/LCP observers (desktop viewport). Provide a Google PageSpeed Insights API key for Lighthouse mobile lab scores and field INP.",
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
