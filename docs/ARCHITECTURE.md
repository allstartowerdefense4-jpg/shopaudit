# ShopAudit architecture

```text
Browser dashboard  ── JSON / NDJSON ──> Next.js routes ─┐
Command-line interface ─────────────────────────────────┼─> @shopaudit/core
Node.js integrations ───────────────────────────────────┘         │
                                                                  ↓
                                                             @shopaudit/shared
```

The dashboard and CLI use the same audit engine. The engine does not require React or Next.js. See the [API contract](API.md) for request and response details.

## Responsibilities

| Module                           | Responsibility                                                                                                                                                                  |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Web](../apps/web/src)           | Form state, stream consumption, evidence and comparisons, local history, imports, downloads. The server routes validate requests and coordinate the audit or PDF export.        |
| [CLI](../packages/cli/src)       | Command options, progress, file output, baselines, and exit policy.                                                                                                             |
| [Core](../packages/core/src)     | HTTP and browser measurements, parsed evidence, audit rules, and report generation. The `/reports` subpath exposes text formats without Node-only crawling or PDF dependencies. |
| [Shared](../packages/shared/src) | TypeScript contracts, URL helpers, scoring, and comparison logic used by multiple packages.                                                                                     |

## How an audit becomes a report

1. [Orchestration](../packages/core/src/auditor.ts) validates the selected rule IDs. The [crawler](../packages/core/src/crawl/crawler.ts) normalizes a public URL, checks crawl policy, discovers sitemap entries, and combines them with internal links. A small sample is deliberate, not a complete inventory.
2. [HTTP handling](../packages/core/src/network/ssrf.ts) checks destinations and redirects and limits response size and time. [Parsing](../packages/core/src/crawl/parser.ts) extracts source HTML signals without running scripts. Pages, internal link probes, and image metadata probes have separate budgets; a page limit isn't a request limit.
3. When enabled and available, [Playwright](../packages/core/src/browser/playwrightRunner.ts) runs Chromium on representative pages. This is a separate execution environment for untrusted storefront content. Its accessibility and timing results are not sourced from static HTML. [PageSpeed](../packages/core/src/integrations/pagespeed.ts) is an optional external measurement.
4. [Rules](../packages/core/src/rules/index.ts) consume the assembled context. Results carry evidence and remediation text. A missing signal is distinct from a measured failure. [Scoring](SCORING.md) uses the selected rules; manual checks are reported separately.
5. The report includes page summaries, limitations, and available inventories. [Exporters](../packages/core/src/exporters) derive files from that report, not from a second crawl. [Comparisons](../packages/shared/src/scoring.ts) use stable rule IDs. Local checklist actions don't change measured evidence or scores.

## Boundaries and failure handling

Audit cancellation propagates via `AbortSignal`. The client treats a missing terminal result as incomplete. An unavailable optional browser or external integration can reduce coverage but shouldn't turn missing measurements into passes or zero-valued timings.

The browser stores history per origin; the project doesn't require a central report database. Reports, logs, history, and artifacts can still disclose URLs or evidence. Restrict access, review retention, and never make arbitrary network execution available to strangers. See [deployment](DEPLOYMENT.md) and [security](../SECURITY.md).

## Extending the engine

Before adding a network request, see if existing evidence is sufficient. A new rule belongs with [the other rules](ADDING_RULES.md); a new signal belongs in the parser or measurement stage with bounds, tests, and an explicit unavailable state. Keep UI-specific formatting out of the score and report contracts.
