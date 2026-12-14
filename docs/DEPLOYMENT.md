# Deployment & Self-Hosting Guide

ShopAudit is designed to run locally for free or self-host cleanly at minimal cost.

## Docker (Self-Hosting `@shopaudit/web`)

```bash
docker build -t shopaudit-web .
docker run -p 3000:3000 shopaudit-web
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
   Installing Chromium adds ~300–400 MB to a container image. The included `Dockerfile` uses Playwright's official base or installs Chromium cleanly; if you want a smaller image without browser checks, omit `playwright install chromium` and ShopAudit will gracefully report browser-dependent rules as `unknown`.
3. **Google PageSpeed Insights (Optional)**:
   No API key is required to run ShopAudit. If you add `PAGESPEED_API_KEY`, PSI is free up to Google's standard daily quota.
4. **Rate Limiting**:
   The web API includes an in-memory per-IP rate limiter (`6` audits/minute). Behind a reverse proxy, ensure `X-Forwarded-For` / `X-Real-IP` headers are forwarded accurately, or place an external rate limiter (Cloudflare / Nginx) in front of public deployments.
