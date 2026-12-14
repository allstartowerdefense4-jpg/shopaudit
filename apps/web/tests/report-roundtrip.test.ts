import { expect, it, vi } from "vitest";
import { runStoreAudit } from "@shopaudit/core";
import { parseImport } from "../src/lib/history";

vi.mock("../../../packages/core/src/network/ssrf.js", async (original) => ({
  ...(await original<typeof import("../../../packages/core/src/network/ssrf.js")>()),
  safeFetch: async (url: string) => {
    const path = new URL(url).pathname;
    const responses: Record<string, string> = {
      "/robots.txt": "User-agent: *\nAllow: /",
      "/": '<title>Fixture home</title><main><a href="/products/tote">Tote</a></main>',
      "/products/tote":
        '<title>Fixture tote</title><meta property="og:title" content="Tote"><main><img src="/tote.webp"><a href="/gone">Old link</a></main>',
    };
    const body = responses[path] ?? "";
    return {
      url,
      finalUrl: url,
      body,
      status: body ? 200 : 404,
      headers: {
        "content-type": path === "/robots.txt" ? "text/plain" : "text/html",
        "x-shopid": "fixture",
      },
      byteLength: Buffer.byteLength(body),
      durationMs: 10,
      redirected: false,
    };
  },
}));

it("accepts full engine output including product, image, link and social metadata in web history", async () => {
  const audit = await runStoreAudit("https://example.com", {
    maxPages: 2,
    mode: "quick",
    useBrowser: false,
    pageSpeedApiKey: "",
  });
  const stored = parseImport(JSON.stringify(audit))[0].report;
  expect(stored).toEqual(JSON.parse(JSON.stringify(audit)));
  expect(stored.inventory?.previewPages?.[1].socialTitle).toBe("Tote");
  expect(stored.inventory?.products).toHaveLength(1);
  expect(stored.inventory?.images).toHaveLength(1);
  expect(stored.inventory?.brokenLinks).toContainEqual(expect.objectContaining({ status: 404 }));
});
