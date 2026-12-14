import dns from "node:dns/promises";
import net from "node:net";
import { Agent, fetch, type Headers } from "undici";
import { isBlockedHostname, isPrivateOrReservedIp, normalizeTargetUrl } from "@shopaudit/shared";

export interface SafeFetchOptions {
  method?: "GET" | "HEAD";
  signal?: AbortSignal;
  requiredOrigin?: string;
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
  userAgent?: string;
  headers?: Record<string, string>;
}

export interface SafeFetchResponse {
  url: string;
  finalUrl: string;
  status: number;
  headers: Record<string, string>;
  body: string;
  byteLength: number;
  durationMs: number;
  redirected: boolean;
  redirectCount?: number;
}

const DEFAULT_USER_AGENT =
  "ShopAuditBot/0.1 (+https://github.com/allstartowerdefense4-jpg/shopaudit; public storefront auditor)";

/**
 * Resolves DNS for a hostname and ensures every resolved IP is public.
 */
export async function assertPublicHost(hostname: string): Promise<string[]> {
  const cleanHost = hostname.trim().replace(/^\[|\]$/g, "");
  if (isBlockedHostname(cleanHost)) {
    throw new Error(`SSRF protection: host "${cleanHost}" is blocked.`);
  }

  if (net.isIP(cleanHost) !== 0) {
    if (isPrivateOrReservedIp(cleanHost)) {
      throw new Error(`SSRF protection: IP "${cleanHost}" is private or reserved.`);
    }
    return [cleanHost];
  }

  let records: Array<{ address: string; family: number }>;
  try {
    records = await dns.lookup(cleanHost, { all: true, verbatim: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new Error(`DNS resolution failed for "${cleanHost}": ${message}`, { cause: err });
  }

  if (!records || records.length === 0) {
    throw new Error(`DNS resolution returned no addresses for "${cleanHost}".`);
  }

  for (const record of records) {
    if (isPrivateOrReservedIp(record.address)) {
      throw new Error(
        `SSRF protection: "${cleanHost}" resolved to private/reserved IP "${record.address}".`,
      );
    }
  }

  return records.map((r) => r.address);
}

async function untilAborted<T>(result: Promise<T>, signal: AbortSignal): Promise<T> {
  let onAbort: (() => void) | undefined;
  try {
    const canceled = new Promise<never>((_, reject) => {
      onAbort = () => reject(signal.reason);
      signal.addEventListener("abort", onAbort, { once: true });
      if (signal.aborted) onAbort();
    });
    return await Promise.race([result, canceled]);
  } finally {
    if (onAbort) signal.removeEventListener("abort", onAbort);
  }
}

/**
 * Performs an HTTP(S) fetch with strict SSRF protection, manual redirect validation,
 * timeout enforcement, and streaming byte-size limits.
 */
export async function safeFetch(
  rawUrl: string,
  options: SafeFetchOptions = {},
): Promise<SafeFetchResponse> {
  const method = options.method ?? "GET";
  const timeoutMs = options.timeoutMs ?? 12_000;
  const maxBytes = options.maxBytes ?? 2_500_000;
  const maxRedirects = options.maxRedirects ?? 5;
  const userAgent = options.userAgent ?? DEFAULT_USER_AGENT;

  let currentUrl = normalizeTargetUrl(rawUrl);
  const startTime = Date.now();
  let redirected = false;
  const visited = new Set<string>();

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    options.signal?.throwIfAborted();
    if (visited.has(currentUrl.href)) throw new Error("The storefront returned a redirect loop.");
    visited.add(currentUrl.href);
    if (options.requiredOrigin && currentUrl.origin !== options.requiredOrigin) {
      throw new Error("Redirect destination is outside the allowed storefront origin.");
    }
    const timeout = AbortSignal.timeout(timeoutMs);
    const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
    const addresses = await untilAborted(assertPublicHost(currentUrl.hostname), signal);
    signal.throwIfAborted();
    const records = addresses.map((address) => ({ address, family: net.isIP(address) }));
    const dispatcher = new Agent({
      connect: {
        autoSelectFamily: true,
        lookup(_hostname, lookupOptions, callback) {
          const selected = records.filter(
            (entry) => !lookupOptions.family || entry.family === lookupOptions.family,
          );
          const first = selected[0];
          if (!first) {
            callback(
              Object.assign(new Error("No approved address for this IP family."), {
                code: "ENOTFOUND",
              }),
              "",
              0,
            );
          } else if (lookupOptions.all) {
            callback(null, selected);
          } else {
            callback(null, first.address, first.family);
          }
        },
      },
    });
    try {
      const response = await fetch(currentUrl.toString(), {
        method,
        redirect: "manual",
        signal,
        dispatcher,
        headers: {
          "user-agent": userAgent,
          accept:
            "text/html,application/xhtml+xml,application/xml;q=0.9,text/plain;q=0.8,*/*;q=0.5",
          "accept-language": "en-US,en;q=0.9",
          ...options.headers,
        },
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        // Drain/cancel body to avoid socket leaks
        await response.body?.cancel().catch(() => {});
        if (!location) {
          return {
            url: rawUrl,
            finalUrl: currentUrl.toString(),
            status: response.status,
            headers: headersToRecord(response.headers),
            body: "",
            byteLength: 0,
            durationMs: Date.now() - startTime,
            redirected,
            redirectCount: hop,
          };
        }
        if (hop === maxRedirects) {
          throw new Error(`Exceeded maximum redirect limit (${maxRedirects}) for ${rawUrl}`);
        }
        const nextRaw = new URL(location, currentUrl).toString();
        currentUrl = normalizeTargetUrl(nextRaw);
        redirected = true;
        continue;
      }

      const headers = headersToRecord(response.headers);

      if (method === "HEAD" || !response.body) {
        await response.body?.cancel().catch(() => {});
        const contentLen = Number(headers["content-length"] ?? 0);
        return {
          url: rawUrl,
          finalUrl: currentUrl.toString(),
          status: response.status,
          headers,
          body: "",
          byteLength: Number.isFinite(contentLen) ? contentLen : 0,
          durationMs: Date.now() - startTime,
          redirected,
          redirectCount: hop,
        };
      }

      const reader = response.body.getReader();
      const chunks: Uint8Array[] = [];
      let totalBytes = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          totalBytes += value.byteLength;
          if (totalBytes > maxBytes) {
            await reader.cancel().catch(() => {});
            // Keep partial up to limit for HTML inspection if needed, or throw?
            // Throwing protects memory, but keeping bounded slice with flag is even nicer;
            // here we enforce strict cap by slicing and stopping cleanly.
            const excess = totalBytes - maxBytes;
            chunks.push(value.subarray(0, Math.max(0, value.byteLength - excess)));
            totalBytes = maxBytes;
            break;
          }
          chunks.push(value);
        }
      }

      const merged = new Uint8Array(totalBytes);
      let offset = 0;
      for (const chunk of chunks) {
        merged.set(chunk, offset);
        offset += chunk.byteLength;
      }
      const body = new TextDecoder("utf-8", { fatal: false }).decode(merged);

      return {
        url: rawUrl,
        finalUrl: currentUrl.toString(),
        status: response.status,
        headers,
        body,
        byteLength: totalBytes,
        durationMs: Date.now() - startTime,
        redirected,
        redirectCount: hop,
      };
    } finally {
      await dispatcher.destroy().catch(() => {});
    }
  }

  throw new Error(`Failed to fetch ${rawUrl}`);
}

function headersToRecord(headers: Headers): Record<string, string> {
  const out: Record<string, string> = {};
  headers.forEach((value, key) => {
    out[key.toLowerCase()] = value;
  });
  return out;
}
