import type { ShopifyDetection } from "@shopaudit/shared";
import type { ParsedPage } from "./types.js";

/**
 * Detects whether a storefront runs on Shopify using HTTP response headers,
 * HTML markers, CDN URLs, and Shopify runtime globals.
 */
export function detectShopify(homePage: ParsedPage, robotsRawText: string): ShopifyDetection {
  const signals: string[] = [];
  const headers = homePage.headers;
  const html = homePage.html;

  if (headers["x-shopid"]) {
    signals.push(`HTTP header x-shopid=${headers["x-shopid"]}`);
  }
  if (headers["x-shopify-stage"]) {
    signals.push(`HTTP header x-shopify-stage=${headers["x-shopify-stage"]}`);
  }
  if ((headers["powered-by"] ?? "").toLowerCase().includes("shopify")) {
    signals.push("HTTP header powered-by: Shopify");
  }
  if (html.includes("cdn.shopify.com")) {
    signals.push("Assets loaded from cdn.shopify.com");
  }
  if (/Shopify\.theme\s*=/.test(html)) {
    signals.push("Shopify.theme JavaScript object detected");
  }
  if (/Shopify\.shop\s*=/.test(html)) {
    signals.push("Shopify.shop JavaScript property detected");
  }
  if (html.includes("shopify-section")) {
    signals.push("Shopify theme sections (.shopify-section) detected");
  }
  if (html.includes("shopify-digital-wallet") || html.includes("shopify-payment-button")) {
    signals.push("Shopify checkout/payment meta or button markers detected");
  }
  if (robotsRawText.includes("Shopify") || robotsRawText.includes("/checkouts/")) {
    signals.push("Shopify storefront routes in robots.txt");
  }

  let themeName: string | undefined;
  const themeMatch = html.match(/Shopify\.theme\s*=\s*\{[^}]*"name"\s*:\s*"([^"]+)"/);
  if (themeMatch?.[1]) {
    themeName = themeMatch[1];
  }

  let myshopifyDomain: string | undefined;
  const shopMatch = html.match(/Shopify\.shop\s*=\s*"([^"]+)"/);
  if (shopMatch?.[1]) {
    myshopifyDomain = shopMatch[1];
  }

  let currency: string | undefined;
  const currencyMatch = html.match(/"active"\s*:\s*"([A-Z]{3})"/);
  if (currencyMatch?.[1]) {
    currency = currencyMatch[1];
  }

  let confidence: ShopifyDetection["confidence"] = "none";
  if (signals.length >= 3 || Boolean(headers["x-shopid"])) {
    confidence = "high";
  } else if (signals.length === 2) {
    confidence = "medium";
  } else if (signals.length === 1) {
    confidence = "low";
  }

  return {
    isShopify: confidence === "high" || confidence === "medium",
    confidence,
    signals,
    themeName,
    shopDomain: new URL(homePage.finalUrl).hostname,
    myshopifyDomain,
    currency,
  };
}
