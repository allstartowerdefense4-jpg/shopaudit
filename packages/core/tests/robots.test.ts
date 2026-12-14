import { describe, expect, it } from "vitest";
import { parseRobotsTxt } from "@shopaudit/core";

describe("parseRobotsTxt", () => {
  it("parses Disallow, Allow precedence, wildcards, and Sitemap directives", () => {
    const raw = `
# Shopify robots.txt example
User-agent: *
Disallow: /admin
Disallow: /cart
Disallow: /collections/*+*
Allow: /collections/sale

Sitemap: https://shop.example.com/sitemap.xml
`;
    const policy = parseRobotsTxt(raw, true);
    expect(policy.found).toBe(true);
    expect(policy.sitemaps).toEqual(["https://shop.example.com/sitemap.xml"]);
    expect(policy.allowsPath("/")).toBe(true);
    expect(policy.allowsPath("/products/canvas-tote")).toBe(true);
    expect(policy.allowsPath("/cart")).toBe(false);
    expect(policy.allowsPath("/collections/boots+black")).toBe(false);
    expect(policy.allowsPath("/collections/sale")).toBe(true);
  });
});
