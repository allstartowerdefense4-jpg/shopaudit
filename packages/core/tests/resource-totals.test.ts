import { describe, expect, it } from "vitest";
import { aggregateResourceTimings } from "../src/browser/resourceTotals.js";

describe("browser resource timing aggregation", () => {
  it("keeps opaque requests out of byte totals and keeps measured cache hits at zero", () => {
    const out = aggregateResourceTimings("https://example.com", [
      {
        url: "https://example.com/",
        initiator: "navigation",
        transferBytes: 3000,
        encodedBytes: 2700,
      },
      {
        url: "https://example.com/base.css?v=2",
        initiator: "link",
        transferBytes: 0,
        encodedBytes: 1100,
      },
      {
        url: "https://static.example/theme.woff2",
        initiator: "css",
        transferBytes: 900,
        encodedBytes: 600,
      },
      {
        url: "https://static.example/opaque.jpg",
        initiator: "img",
        transferBytes: 0,
        encodedBytes: 0,
      },
    ]);
    expect(out).toMatchObject({
      observedRequests: 4,
      measuredRequests: 3,
      measuredTransferBytes: 3900,
      thirdPartyMeasuredBytes: 900,
    });
    expect(out.byType).toMatchObject({ document: 3000, font: 900, image: 0, style: 0 });
  });

  it("reports bytes as unavailable for wholly opaque or absent samples", () => {
    expect(aggregateResourceTimings("https://example.com", []).measuredTransferBytes).toBeNull();
  });
});
