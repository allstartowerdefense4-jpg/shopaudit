# Security Policy

## Scope & Design Principles

ShopAudit is designed to analyze **publicly available storefront content only**. By design:

- It never attempts to bypass authentication, password-protected storefronts, CAPTCHAs, or access controls.
- It never modifies the audited store or performs intrusive vulnerability scanning.
- It does not request customer records. Reports can contain public page text and submitted URLs; do not enter private URLs or secrets, and review reports before sharing.
- It does not require Shopify Admin API credentials or database secrets.

## SSRF & Network Safeguards

When self-hosting ShopAudit (`@shopaudit/web` or `@shopaudit/core`), the crawler enforces:

1. **URL Validation (`@shopaudit/shared`)**: Only `http:` and `https:` schemes on ports 80/443 without embedded credentials are permitted.
2. **Private & Reserved IP Blocking (`packages/core/src/network/ssrf.ts`)**: Before connecting, DNS records are resolved and checked against loopback (`127.0.0.0/8`, `::1`), RFC1918 private networks (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`), link-local / cloud metadata (`169.254.0.0/16`, `fe80::/10`), CGNAT (`100.64.0.0/10`), ULA (`fc00::/7`), and IPv4-mapped IPv6 addresses.
3. **Connection Pinning & Redirect Hop Validation**: The Node HTTP client connects only to the addresses checked for the current hop; HTTP 3xx redirects are handled manually (max 5 hops), re-validating each `Location` destination and resolved IP before following.
4. **Browser Subresource Guard (`packages/core/src/browser/playwrightRunner.ts`)**: Playwright filters observed requests, blocks service workers and WebSockets, and permits only passive HTTP methods for network requests. This path is not a replacement for independent egress isolation.
5. **Resource Bounds**: Request timeouts, streaming byte-size caps, concurrency limits, `robots.txt` compliance, and API route rate limiting protect both the host server and target storefronts.

## Deployment boundary

The in-app URL, DNS, and browser route checks are not network isolation. The default local dashboard listens on loopback. Before allowing untrusted users to submit targets, put the service behind authentication and enforce private-network and metadata-endpoint denies at the network boundary for both HTTP and browser traffic.

## Reporting a Vulnerability

If you discover a security vulnerability (for example, an SSRF bypass, CSV formula injection, or XSS in the web dashboard):

- **Do not** open a public GitHub issue with exploit details.
- Report it privately via GitHub Security Advisories on the repository ("Security" > "Report a vulnerability"), or contact the repository maintainer directly.
- Include reproduction steps, affected package(s), and impact assessment.

We aim to acknowledge reports within 72 hours and ship verified patches promptly.
