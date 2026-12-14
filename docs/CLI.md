# ShopAudit CLI

From the repository root, install dependencies and build the CLI plus its workspace dependencies:

```sh
pnpm install --frozen-lockfile
pnpm --filter 'shopaudit...' build
node packages/cli/dist/index.js --help
node packages/cli/dist/index.js --list-rules --category seo --format json
```

The examples below use `shopaudit` as shorthand for `node packages/cli/dist/index.js`. This is a local build, not an npm release. Replace the example host with a public storefront you have permission to audit. Never put passwords, private preview tokens or customer data in URLs.

```sh
shopaudit https://store.example --quick --no-browser
shopaudit https://store.example --standard --max-pages 20 --category seo
shopaudit https://store.example --deep --authorized --output audit.pdf
shopaudit https://store.example --output before.json --non-interactive
shopaudit https://store.example --compare before.json --output after.json --fail-on critical
shopaudit https://store.example --format md
shopaudit https://store.example --output report.html
```

## Options

| Flag                                | Behavior                                                                                                                                                                               |
| :---------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--quick` / `--standard` / `--deep` | Up to 5, 25 or 100 sampled pages. Select one mode. Deep requires explicit `--authorized` on every run.                                                                                 |
| `-m, --max-pages <n>`               | Lower the selected budget. Without a mode the default is 12 and the maximum is 30.                                                                                                     |
| `-t, --timeout <ms>`                | Per-request timeout, 1–120000 ms (default 12000).                                                                                                                                      |
| `--no-browser`                      | Skip Playwright and axe. Missing measurements remain unknown.                                                                                                                          |
| `--category <name>`                 | Filter rules and scoring to `seo`, `performance`, `shopify` or `accessibility`. This is not a crawl filter.                                                                            |
| `--list-rules`                      | Display registered rules without a URL or network access. Supports table, JSON, category and file output.                                                                              |
| `--psi-key <key>`                   | Enable the optional Google PageSpeed Insights service. Prefer the `SHOPAUDIT_PSI_KEY` environment variable to keep keys out of shell history. This sends the storefront URL to Google. |
| `-f, --format <type>`               | `table` (default), `json`, `csv`, `pdf`, `md` or `html`. PDF requires a file; HTML is standalone and has no script or remote dependencies.                                             |
| `-o, --output <file>`               | Write to a file instead of stdout. Explicit format overrides file extension, which overrides config. Existing output files are replaced.                                               |
| `--compare <file.json>`             | Load a previous JSON audit (up to 16 MiB). Table includes deltas and warnings; JSON includes a `comparison` field. Other formats send a comparison summary to stderr.                  |
| `--fail-on <level>`                 | Exit 1 **after** writing a report if any failing check meets or exceeds `critical`, `high`, `medium` or `low`. Unknown and inapplicable checks do not trigger the gate.                |
| `--non-interactive`                 | No progress, save notices or ANSI colors. Machine-readable reports do not include progress.                                                                                            |
| `--config <file>`                   | Read explicit defaults from a JSON object up to 64 KiB. No automatic file discovery.                                                                                                   |
| `--help` / `--version`              | Show usage or installed version without auditing.                                                                                                                                      |

Robots restrictions are always respected. The old `--no-robots` override is no longer supported. Compare the same store, rule selection, integrations and page sample for a meaningful result. Inspect coverage as well as score; a successful command does not imply every check was measured.

## Configuration and CI

```json
{
  "mode": "quick",
  "maxPages": 3,
  "timeout": 12000,
  "browser": false,
  "category": "seo",
  "format": "json",
  "failOn": "high",
  "nonInteractive": true
}
```

All fields above are optional and are the only accepted keys. Pass `--config shopaudit.json`; explicit flags override defaults. Authorization, paths and credentials cannot be set by configuration.

Exit codes: `0` completed without triggering a gate, `1` severity gate triggered, `2` invalid input or baseline, `3` audit or file error, `130` interrupted. Keep JSON reports private if they contain storefront URLs or evidence you do not intend to share. See [GitHub Action setup](GITHUB_ACTION.md) for artifact upload and comparisons.
