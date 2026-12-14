import { beforeEach, describe, expect, it, vi } from "vitest";
import { safeFetch } from "../src/network/ssrf.js";
import { fetchSitemapUrls } from "../src/crawl/sitemap.js";

vi.mock("../src/network/ssrf.js", () => ({ safeFetch: vi.fn() }));

const base = "https://example.com";
const index = (...children: string[]) =>
  "<sitemapindex>" +
  children.map((url) => `<sitemap><loc>${url}</loc></sitemap>`).join("") +
  "</sitemapindex>";
const list = (...pages: string[]) =>
  "<urlset>" + pages.map((url) => `<url><loc>${url}</loc></url>`).join("") + "</urlset>";

function fixture(contents: Record<string, string>) {
  vi.mocked(safeFetch).mockImplementation(async (url) => ({
    url,
    finalUrl: url,
    body: contents[url] ?? "",
    status: url in contents ? 200 : 404,
    headers: {},
    byteLength: (contents[url] ?? "").length,
    durationMs: 0,
    redirected: false,
  }));
}

describe("bounded sitemap discovery", () => {
  beforeEach(() => vi.resetAllMocks());

  it("follows nested same-origin indexes and omits duplicate and off-origin URLs", async () => {
    fixture({
      [base + "/sitemap.xml"]: index(base + "/nested.xml", "https://other.example/sitemap.xml"),
      [base + "/nested.xml"]: index(base + "/nested.xml", base + "/products.xml"),
      [base + "/products.xml"]: list(
        base + "/products/a",
        base + "/products/a#details",
        "https://other.example/page",
      ),
    });
    const result = await fetchSitemapUrls([base + "/sitemap.xml"]);
    expect(result).toMatchObject({ found: true, urls: [base + "/products/a"] });
    expect(vi.mocked(safeFetch).mock.calls.map(([url]) => url)).toEqual([
      base + "/sitemap.xml",
      base + "/nested.xml",
      base + "/products.xml",
    ]);
  });

  it("enforces a global child budget and a distinct URL cap", async () => {
    fixture({
      [base + "/sitemap.xml"]: index(base + "/first.xml", base + "/second.xml"),
      [base + "/first.xml"]: list(base + "/first", base + "/first", base + "/later"),
      [base + "/second.xml"]: list(base + "/second"),
    });
    expect((await fetchSitemapUrls([base + "/sitemap.xml"], 1000, 1, 1)).urls).toEqual([
      base + "/first",
    ]);
    expect(safeFetch).toHaveBeenCalledTimes(2);
  });

  it("stops without a request when already canceled", async () => {
    const signal = AbortSignal.abort(new Error("canceled"));
    await expect(fetchSitemapUrls([base + "/sitemap.xml"], 1000, 4, 200, signal)).rejects.toThrow(
      "canceled",
    );
    expect(safeFetch).not.toHaveBeenCalled();
  });
});
