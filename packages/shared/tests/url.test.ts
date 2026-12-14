import { describe, expect, it } from "vitest";
import { isPrivateOrReservedIp, normalizeTargetUrl } from "@shopaudit/shared";

describe("URL & SSRF IP validation", () => {
  it("normalizes valid public URLs", () => {
    expect(normalizeTargetUrl("example.com").toString()).toBe("https://example.com/");
    expect(normalizeTargetUrl("https://shop.example.com/products/hat#top").toString()).toBe(
      "https://shop.example.com/products/hat",
    );
  });

  it("rejects non-HTTP(S) schemes, credentials, and non-standard ports", () => {
    expect(() => normalizeTargetUrl("ftp://example.com")).toThrow();
    expect(() => normalizeTargetUrl("file:///etc/passwd")).toThrow();
    expect(() => normalizeTargetUrl("https://user:pass@example.com")).toThrow();
    expect(() => normalizeTargetUrl("https://example.com:8080")).toThrow();
  });

  it("blocks localhost, internal hostnames, and private/metadata IPs", () => {
    const blockedUrls = [
      "http://localhost",
      "http://127.0.0.1",
      "http://169.254.169.254/latest/meta-data/",
      "http://10.0.0.1",
      "http://172.16.5.4",
      "http://192.168.1.10",
      "http://[::1]/",
      "http://my-service.internal",
      "http://printer.local",
      "http://redis",
    ];
    for (const u of blockedUrls) {
      expect(() => normalizeTargetUrl(u)).toThrow();
    }
  });

  it("detects private/reserved IPv4 and IPv6 addresses including IPv4-mapped IPv6", () => {
    expect(isPrivateOrReservedIp("127.0.0.1")).toBe(true);
    expect(isPrivateOrReservedIp("10.20.30.40")).toBe(true);
    expect(isPrivateOrReservedIp("100.64.0.1")).toBe(true);
    expect(isPrivateOrReservedIp("169.254.169.254")).toBe(true);
    expect(isPrivateOrReservedIp("172.31.255.255")).toBe(true);
    expect(isPrivateOrReservedIp("192.168.0.1")).toBe(true);
    expect(isPrivateOrReservedIp("::1")).toBe(true);
    expect(isPrivateOrReservedIp("fc00::1")).toBe(true);
    expect(isPrivateOrReservedIp("fe80::1")).toBe(true);
    expect(isPrivateOrReservedIp("::ffff:127.0.0.1")).toBe(true);
    expect(isPrivateOrReservedIp("::ffff:7f00:1")).toBe(true);

    expect(isPrivateOrReservedIp("93.184.216.34")).toBe(false);
    expect(isPrivateOrReservedIp("2606:4700:4700::1111")).toBe(false);
  });
});
