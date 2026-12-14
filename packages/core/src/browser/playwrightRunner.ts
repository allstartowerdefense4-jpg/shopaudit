import { normalizeTargetUrl } from "@shopaudit/shared";
import { aggregateResourceTimings } from "./resourceTotals.js";
import { assertPublicHost } from "../network/ssrf.js";
import type { PlaywrightPageMetrics, PlaywrightRunResult } from "../crawl/types.js";

/**
 * Runs headless Chromium via Playwright with strict SSRF subresource filtering,
 * injects axe-core for WCAG 2.1 A/AA checks, and captures runtime Web Vitals & keyboard metrics.
 * Gracefully degrades if Chromium is unavailable or disabled.
 */
export async function runPlaywrightAudit(
  urls: string[],
  timeoutMs = 20_000,
  signal?: AbortSignal,
): Promise<PlaywrightRunResult> {
  signal?.throwIfAborted();
  if (urls.length === 0) {
    return { used: false, skippedReason: "No pages available for browser analysis.", metrics: [] };
  }

  let chromium: (typeof import("playwright"))["chromium"];
  let axeSource: string;
  try {
    const pw = await import("playwright");
    chromium = pw.chromium;
    const axeMod = await import("axe-core");
    axeSource =
      (axeMod as unknown as { source?: string; default?: { source?: string } }).source ??
      (axeMod as unknown as { default?: { source?: string } }).default?.source ??
      "";
    if (!axeSource) {
      throw new Error("axe-core source bundle not found");
    }
  } catch (err) {
    return {
      used: false,
      skippedReason: `Playwright or axe-core unavailable: ${err instanceof Error ? err.message : String(err)}`,
      metrics: [],
    };
  }

  let browser: import("playwright").Browser;
  try {
    browser = await chromium.launch({
      headless: true,
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
    });
  } catch (err) {
    return {
      used: false,
      skippedReason: `Chromium browser binary unavailable (${err instanceof Error ? err.message.split("\n")[0] : String(err)}). Run "npx playwright install chromium" to enable browser & axe-core checks.`,
      metrics: [],
    };
  }

  const abortBrowser = () => {
    void browser.close().catch(() => {});
  };
  signal?.addEventListener("abort", abortBrowser, { once: true });
  const metrics: PlaywrightPageMetrics[] = [];
  const dnsCache = new Map<string, boolean>();

  try {
    signal?.throwIfAborted();
    const context = await browser.newContext({
      serviceWorkers: "block",
      viewport: { width: 1366, height: 900 },
      userAgent:
        "Mozilla/5.0 (compatible; ShopAuditBot/0.1; +https://github.com/allstartowerdefense4-jpg/shopaudit)",
      javaScriptEnabled: true,
    });

    // Block persistent WebSocket channels; the browser remains trusted-input only
    // because routing is not a substitute for network-level egress restrictions.
    await context.routeWebSocket("**/*", (socket) => {
      void socket.close();
    });
    // Best-effort validation of browser navigation and subresources covered by routing.
    await context.route("**/*", async (route) => {
      const reqUrl = route.request().url();
      if (reqUrl.startsWith("data:") || reqUrl.startsWith("blob:") || reqUrl === "about:blank") {
        await route.continue();
        return;
      }
      try {
        const parsed = normalizeTargetUrl(reqUrl);
        if (!["GET", "HEAD", "OPTIONS"].includes(route.request().method())) {
          await route.abort("blockedbyclient");
          return;
        }
        const cached = dnsCache.get(parsed.hostname);
        if (cached === false) {
          await route.abort("blockedbyclient");
          return;
        }
        if (cached === undefined) {
          try {
            await assertPublicHost(parsed.hostname);
            dnsCache.set(parsed.hostname, true);
          } catch {
            dnsCache.set(parsed.hostname, false);
            await route.abort("blockedbyclient");
            return;
          }
        }
        await route.continue();
      } catch {
        await route.abort("blockedbyclient");
      }
    });

    for (const targetUrl of urls.slice(0, 2)) {
      signal?.throwIfAborted();
      const page = await context.newPage();
      try {
        await page.addInitScript(() => {
          const w = window as unknown as {
            __saPerf?: { lcpMs: number | null; cls: number };
          };
          w.__saPerf = { lcpMs: null, cls: 0 };
          try {
            new PerformanceObserver((list) => {
              const entries = list.getEntries();
              const last = entries[entries.length - 1];
              if (last && w.__saPerf) {
                w.__saPerf.lcpMs = Math.round(last.startTime);
              }
            }).observe({ type: "largest-contentful-paint", buffered: true });
          } catch {
            // LCP observer unsupported
          }
          try {
            new PerformanceObserver((list) => {
              for (const entry of list.getEntries() as Array<
                PerformanceEntry & { hadRecentInput?: boolean; value?: number }
              >) {
                if (!entry.hadRecentInput && typeof entry.value === "number" && w.__saPerf) {
                  w.__saPerf.cls += entry.value;
                }
              }
            }).observe({ type: "layout-shift", buffered: true });
          } catch {
            // Layout shift observer unsupported
          }
        });

        await page.goto(targetUrl, { waitUntil: "domcontentloaded", timeout: timeoutMs });
        await page.waitForLoadState("networkidle", { timeout: 6000 }).catch(() => {});
        await page.waitForTimeout(500);

        const perfAndKeyboard = await page.evaluate(() => {
          const w = window as unknown as {
            __saPerf?: { lcpMs: number | null; cls: number };
          };
          const nav = performance.getEntriesByType("navigation")[0] as
            PerformanceNavigationTiming | undefined;
          const paints = performance.getEntriesByType("paint");
          const fcp = paints.find((p) => p.name === "first-contentful-paint");

          const ttfbMs = nav ? Math.round(nav.responseStart - nav.requestStart) : null;
          const fcpMs = fcp ? Math.round(fcp.startTime) : null;
          const lcpMs = w.__saPerf?.lcpMs ?? null;
          const cls = w.__saPerf ? Number(w.__saPerf.cls.toFixed(4)) : null;

          // Keyboard & focus checks
          const firstLinks = Array.from(document.querySelectorAll("a[href]")).slice(0, 6);
          const hasSkipLink = firstLinks.some((a) => {
            const href = a.getAttribute("href") || "";
            const txt = (a.textContent || "").toLowerCase();
            return href.startsWith("#") && (txt.includes("skip") || txt.includes("content"));
          });

          const positiveTabindexCount = Array.from(document.querySelectorAll("[tabindex]")).filter(
            (el) => Number(el.getAttribute("tabindex")) > 0,
          ).length;

          const interactiveEls = Array.from(document.querySelectorAll("button, a[href]"));
          let interactiveWithoutNameCount = 0;
          for (const el of interactiveEls) {
            const style = window.getComputedStyle(el);
            if (style.display === "none" || style.visibility === "hidden") continue;
            const text = (el.textContent || "").trim();
            const aria = (el.getAttribute("aria-label") || "").trim();
            const labelledBy = (el.getAttribute("aria-labelledby") || "").trim();
            const title = (el.getAttribute("title") || "").trim();
            const imgAlt = el.querySelector("img[alt]")?.getAttribute("alt")?.trim() || "";
            if (!text && !aria && !labelledBy && !title && !imgAlt) {
              interactiveWithoutNameCount += 1;
            }
          }

          const resourceEntries = [
            ...(nav ? [nav] : []),
            ...(performance.getEntriesByType("resource") as PerformanceResourceTiming[]).slice(
              0,
              300,
            ),
          ].map((entry) => ({
            url: entry.name,
            initiator: entry.entryType === "navigation" ? "navigation" : entry.initiatorType,
            transferBytes: entry.transferSize,
            encodedBytes: entry.encodedBodySize,
          }));
          return {
            resourceEntries,
            ttfbMs,
            fcpMs,
            lcpMs,
            cls,
            hasSkipLink,
            positiveTabindexCount,
            interactiveWithoutNameCount,
          };
        });

        await page.addScriptTag({ content: axeSource });
        const axeResults = await page.evaluate(async () => {
          const w = window as unknown as {
            axe: {
              run: (
                ctx: Document,
                opts: unknown,
              ) => Promise<{
                violations: Array<{
                  id: string;
                  impact: string | null;
                  description: string;
                  help: string;
                  helpUrl: string;
                  nodes: Array<{ target: string[] }>;
                }>;
                incomplete: Array<{
                  id: string;
                  description: string;
                  help: string;
                  helpUrl: string;
                  nodes: Array<{ target: string[] }>;
                }>;
              }>;
            };
          };
          return w.axe.run(document, {
            runOnly: {
              type: "tag",
              values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
            },
          });
        });

        const { resourceEntries, ...timings } = perfAndKeyboard;
        metrics.push({
          url: targetUrl,
          ...timings,
          resourceTotals: aggregateResourceTimings(page.url(), resourceEntries),
          axeViolations: axeResults.violations.map((v) => ({
            id: v.id,
            impact: v.impact ?? null,
            description: v.description,
            help: v.help,
            helpUrl: v.helpUrl,
            nodesCount: v.nodes.length,
            sampleTargets: v.nodes.slice(0, 3).map((n) => n.target.join(" ")),
          })),
          axeIncomplete: axeResults.incomplete.map((inc) => ({
            id: inc.id,
            description: inc.description,
            help: inc.help,
            helpUrl: inc.helpUrl,
            nodesCount: inc.nodes.length,
          })),
        });
      } catch {
        // Skip failed page cleanly; if zero pages succeed, PlaywrightRunResult handles it
      } finally {
        await page.close().catch(() => {});
      }
    }

    signal?.throwIfAborted();
    await context.close().catch(() => {});
  } finally {
    signal?.removeEventListener("abort", abortBrowser);
    await browser.close().catch(() => {});
  }

  if (metrics.length === 0) {
    return {
      used: false,
      skippedReason: "Playwright ran but could not load any page within the timeout.",
      metrics: [],
    };
  }

  return { used: true, metrics };
}
