# Contributing to ShopAudit

Thank you for considering a contribution to ShopAudit! Because this project aims to be genuinely useful to Shopify merchants and developers, we value accuracy, clear diagnostics, and thorough tests over raw feature count.

## Development Workflow

1. Fork and clone the repository.
2. Install dependencies with `pnpm install`.
3. Build all packages: `pnpm build`.
4. Run tests, typechecks, and linting:
   ```bash
   pnpm test
   pnpm typecheck
   pnpm lint
   ```
5. Create a feature branch from `main` and open a Pull Request using our PR template.

## Adding a New Audit Rule

ShopAudit's rule engine in `packages/core/src/rules/` is intentionally modular so you can add a rule without touching the crawler or web UI.

Read [docs/ADDING_RULES.md](docs/ADDING_RULES.md) for the step-by-step guide. Every rule must include:
- Unique `id`, `name`, `category`, `description`, `severity`, and `difficulty`
- Real detection logic returning `pass`, `fail`, or `unknown`
- Exact `evidence` items with affected URLs
- Actionable `fixSteps` (and `shopifyFixSteps` where relevant)
- Reference `docsUrl`
- Automated Vitest coverage in `packages/core/tests/`

## Beginner-Friendly Contribution Opportunities (`good first issue`)

These are concrete, self-contained improvements that do not require deep knowledge of the entire repository:

1. **Add `seo-twitter-cards` rule**: Check `twitter:card`, `twitter:title`, and `twitter:image` meta tags on crawled pages and document Shopify `social-meta-tags.liquid` fixes.
2. **Add `shopify-favicon` rule**: Verify `<link rel="icon">` / `<link rel="shortcut icon">` exists and returns HTTP 200 on the storefront homepage.
3. **Add `shopify-hreflang-validation` rule**: For multi-currency/multi-language Shopify Markets stores, validate `<link rel="alternate" hreflang="...">` syntax and reciprocal/x-default tags.
4. **Add `perf-html-payload-size` rule**: Flag bloated Liquid HTML documents exceeding 250 KB uncompressed HTML (common when themes inline large JSON blobs or SVGs).
5. **CLI `--quiet` flag**: Suppress stderr progress logs when piping `--format table` output into files.
6. **Web UI keyboard shortcut**: Focus the storefront URL input when pressing `/` while not typing in an input.

## Code Quality Expectations

- Never fabricate audit measurements or use placeholder mock results in production code.
- If a check cannot be verified (e.g., missing browser or header), return `status: "unknown"` with a clear `unknownReason`.
- Respect all SSRF, `robots.txt`, and rate-limiting safeguards in `packages/core/src/network/ssrf.ts`.
