import { afterEach, describe, expect, it, vi } from "vitest";
import { gatherCoreWebVitals } from "../src/integrations/pagespeed.js";

const disabled = { used: false, metrics: [] };

describe("lab and field performance measurements", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("keeps Lighthouse lab values and CrUX percentiles separate", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            lighthouseResult: { audits: { "largest-contentful-paint": { numericValue: 1200 } } },
            loadingExperience: {
              metrics: {
                LARGEST_CONTENTFUL_PAINT_MS: { percentile: 2600 },
                CUMULATIVE_LAYOUT_SHIFT_SCORE: { percentile: 13 },
                INTERACTION_TO_NEXT_PAINT: { percentile: 180 },
              },
            },
          }),
        ),
      ),
    );
    const report = await gatherCoreWebVitals("https://example.com", disabled, "fixture");
    expect(report).toMatchObject({
      source: "pagespeed_insights",
      lcpMs: 1200,
      field: { scope: "page", lcpMs: 2600, cls: 0.13, inpMs: 180 },
    });
    expect(report.inpMs).toBeUndefined();
  });

  it("falls back without passing fake timings on an unavailable optional integration", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    expect(await gatherCoreWebVitals("https://example.com", disabled, "fixture")).toMatchObject({
      source: "unavailable",
    });
  });
});
