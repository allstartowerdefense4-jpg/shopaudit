# CLI Reference (`shopaudit`)

## Installation / Execution

From the monorepo build:
```bash
node packages/cli/dist/index.js https://example.com
```

Or once published to npm (verify package name availability before publishing):
```bash
npx shopaudit https://example.com
```

## Options

| Flag | Description | Default |
| :--- | :--- | :--- |
| `-f, --format <format>` | Output format: `table`, `json`, `csv`, `pdf` | `table` |
| `-o, --output <path>` | Write report to file (auto-detects `.json`, `.csv`, `.pdf`) | stdout |
| `-m, --max-pages <n>` | Maximum pages to crawl (`1`–`30`) | `12` |
| `-t, --timeout <ms>` | Per-request timeout in ms | `12000` |
| `--no-browser` | Skip Playwright + `axe-core` browser checks | browser enabled |
| `--psi-key <key>` | Optional Google PageSpeed Insights API key | unset |
| `--no-robots` | Ignore `robots.txt` disallow rules (not recommended) | respects `robots.txt` |
| `--compare <file.json>` | Compare current audit against an earlier JSON report | unset |
| `--fail-on <severity>` | Exit code `1` if any failing rule meets `critical\|high\|medium\|low` | unset |

## CI Pipeline Example

```bash
npx shopaudit https://staging-store.example.com --no-browser --fail-on critical --output audit.json
```
