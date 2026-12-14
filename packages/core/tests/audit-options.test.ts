import { describe, expect, it } from "vitest";
import { crawlStorefront, resolvePageLimit } from "../src/crawl/crawler.js";
import { safeFetch } from "../src/network/ssrf.js";

describe("audit mode and cancellation", () => {
  it("applies explicit mode budgets and requires authorization for deep", () => {
    expect(resolvePageLimit()).toBe(12);
    expect(resolvePageLimit({ mode: "quick", maxPages: 90 })).toBe(5);
    expect(resolvePageLimit({ mode: "standard" })).toBe(25);
    expect(resolvePageLimit({ mode: "deep", authorized: true, maxPages: 200 })).toBe(100);
    expect(() => resolvePageLimit({ mode: "deep" })).toThrow(/authorization/);
    expect(() => resolvePageLimit({ maxPages: Number.NaN })).toThrow(/positive integer/);
  });

  it("stops both audit and transport on pre-aborted requests", async () => {
    const reason = new Error("stopped by caller");
    const signal = AbortSignal.abort(reason);
    await expect(crawlStorefront("https://example.com", { signal })).rejects.toBe(reason);
    await expect(safeFetch("https://example.com", { signal })).rejects.toBe(reason);
  });
});
