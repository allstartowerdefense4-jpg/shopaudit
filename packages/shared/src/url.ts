import net from "node:net";

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "ip6-localhost",
  "ip6-loopback",
  "metadata.google.internal",
  "metadata",
]);

const BLOCKED_SUFFIXES = [".local", ".internal", ".localhost", ".localdomain", ".home.arpa"];

/**
 * Parses an IPv4 address string into an unsigned 32-bit integer, or null if invalid.
 */
function ipv4ToInt(ip: string): number | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  let result = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const num = Number(part);
    if (num < 0 || num > 255) return null;
    result = (result << 8) | num;
  }
  return result >>> 0;
}

function inCidr4(ipInt: number, base: string, prefixLen: number): boolean {
  const baseInt = ipv4ToInt(base);
  if (baseInt === null) return false;
  const mask = prefixLen === 0 ? 0 : (~0 << (32 - prefixLen)) >>> 0;
  return (ipInt & mask) === (baseInt & mask);
}

/**
 * Checks if an IPv4 or IPv6 address belongs to a loopback, private, link-local,
 * carrier-grade NAT, multicast, or otherwise reserved range.
 */
export function isPrivateOrReservedIp(rawIp: string): boolean {
  const ip = rawIp
    .trim()
    .replace(/^\[|\]$/g, "")
    .split("%")[0]
    .toLowerCase();
  const family = net.isIP(ip);
  if (family === 0) return true;

  if (family === 4) {
    const ipInt = ipv4ToInt(ip);
    if (ipInt === null) return true;
    const blockedRanges: Array<[string, number]> = [
      ["0.0.0.0", 8], // "This" network
      ["10.0.0.0", 8], // RFC1918 private
      ["100.64.0.0", 10], // CGNAT RFC6598
      ["127.0.0.0", 8], // Loopback
      ["169.254.0.0", 16], // Link-local / Cloud metadata
      ["172.16.0.0", 12], // RFC1918 private
      ["192.0.0.0", 24], // IETF protocol assignments
      ["192.0.2.0", 24], // TEST-NET-1
      ["192.88.99.0", 24], // 6to4 relay anycast
      ["192.168.0.0", 16], // RFC1918 private
      ["198.18.0.0", 15], // Benchmarking
      ["198.51.100.0", 24], // TEST-NET-2
      ["203.0.113.0", 24], // TEST-NET-3
      ["224.0.0.0", 4], // Multicast
      ["240.0.0.0", 4], // Reserved / Broadcast
    ];
    return blockedRanges.some(([base, prefix]) => inCidr4(ipInt, base, prefix));
  }

  // IPv6 checks
  if (ip === "::" || ip === "::1") return true;

  // IPv4-mapped IPv6 (e.g. ::ffff:127.0.0.1 or ::ffff:7f00:1)
  if (ip.startsWith("::ffff:")) {
    const tail = ip.slice("::ffff:".length);
    if (net.isIP(tail) === 4) {
      return isPrivateOrReservedIp(tail);
    }
    const hexParts = tail.split(":");
    if (hexParts.length === 2) {
      const hi = parseInt(hexParts[0], 16);
      const lo = parseInt(hexParts[1], 16);
      if (!Number.isNaN(hi) && !Number.isNaN(lo)) {
        const ipv4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
        return isPrivateOrReservedIp(ipv4);
      }
    }
  }

  // Expand first hextet to inspect prefix
  const firstHextetStr = ip.split(":")[0] || "0";
  const firstHextet = parseInt(firstHextetStr, 16);
  if (Number.isNaN(firstHextet)) return true;

  // fc00::/7 Unique local addresses
  if ((firstHextet & 0xfe00) === 0xfc00) return true;
  // fe80::/10 Link-local
  if ((firstHextet & 0xffc0) === 0xfe80) return true;
  // ff00::/8 Multicast
  if ((firstHextet & 0xff00) === 0xff00) return true;
  // 2001:db8::/32 Documentation
  if (ip.startsWith("2001:db8:") || ip.startsWith("2001:0db8:")) return true;

  return false;
}

export function isBlockedHostname(hostname: string): boolean {
  const h = hostname.trim().toLowerCase().replace(/\.$/, "");
  if (!h) return true;
  if (BLOCKED_HOSTNAMES.has(h)) return true;
  if (BLOCKED_SUFFIXES.some((s) => h.endsWith(s))) return true;
  if (net.isIP(h) !== 0 && isPrivateOrReservedIp(h)) return true;
  // Require at least one dot for public hostnames (reject single-label internal names)
  if (net.isIP(h) === 0 && !h.includes(".")) return true;
  return false;
}

/**
 * Validates and normalizes a user-supplied target URL.
 * Enforces http/https, rejects embedded credentials, non-standard ports, and private/local hosts.
 */
export function normalizeTargetUrl(rawInput: string): URL {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    throw new Error("Please enter a store URL.");
  }

  const withScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed) ? trimmed : `https://${trimmed}`;

  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
    throw new Error(`Invalid URL: "${rawInput}"`);
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(`Unsupported protocol "${parsed.protocol}". Only http and https are allowed.`);
  }

  if (parsed.username || parsed.password) {
    throw new Error("URLs containing embedded credentials are not allowed.");
  }

  if (parsed.port && parsed.port !== "80" && parsed.port !== "443") {
    throw new Error(
      `Custom port "${parsed.port}" is not permitted. Only ports 80 and 443 are allowed.`,
    );
  }

  if (isBlockedHostname(parsed.hostname)) {
    throw new Error(
      `Host "${parsed.hostname}" is local, private, or reserved and cannot be audited.`,
    );
  }

  parsed.hash = "";
  return parsed;
}
