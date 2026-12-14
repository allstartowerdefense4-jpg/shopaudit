# Deployment & Self-Hosting Guide

The dashboard is intended for local or trusted use. Do not expose the audit API directly to the public internet. Remote installations need authentication, rate limits or quotas, resource limits, and network egress controls blocking internal destinations.

## Docker (Self-Hosting `@shopaudit/web`)

```bash
docker build -t shopaudit-web .
docker run -p 127.0.0.1:3000:3000 shopaudit-web
```

Or using Docker Compose:
```bash
docker compose up --build
```

## Honest Hosting Considerations & Limitations

1. **Serverless Function Timeouts**:
   Multi-page crawling plus headless Chromium (`playwright` + `axe-core`) typically takes **8–25 seconds** depending on target storefront latency. Standard 10-second serverless free tiers (such as hobby serverless functions with short limits) may time out when Playwright is enabled.
   - **Recommended low-cost setup**: Run on a single small container/VPS (e.g., Fly.io, Railway, Render, Hetzner, or Docker on your own machine) with at least **1 GB RAM** when Chromium is enabled, or disable browser checks (`useBrowser: false`) for lightweight HTTP-only execution.
2. **Playwright Binary Size**:
   The default image omits Chromium, so runtime-only rules report unknown. Custom images with Chromium need browser isolation and network-level egress restrictions.
3. **Google PageSpeed Insights (Optional)**:
   No API key is required to run ShopAudit. If you add `PAGESPEED_API_KEY`, PSI is free up to Google's standard daily quota.
4. **Rate Limiting**:
   The web API includes an in-memory per-IP rate limiter (`6` audits/minute). Behind a reverse proxy, ensure `X-Forwarded-For` / `X-Real-IP` headers are forwarded accurately, or place an external rate limiter (Cloudflare / Nginx) in front of any deployment reachable by other users. The built-in rate limit is not an abuse-control boundary.
