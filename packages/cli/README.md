# ShopAudit CLI

Audit a public Shopify storefront from a local checkout. From the repository root:

```sh
pnpm install --frozen-lockfile
pnpm --filter 'shopaudit...' build
node packages/cli/dist/index.js --list-rules
node packages/cli/dist/index.js --help
node packages/cli/dist/index.js https://store.example --quick --no-browser --output report.json
```

Use a store you are authorized to audit. Deep mode requires `--authorized`; robots restrictions always apply. JSON, CSV, Markdown, standalone HTML and PDF exports are supported. PDF requires `--output`. See the [CLI reference](https://github.com/allstartowerdefense4-jpg/shopaudit/blob/main/docs/CLI.md) for configuration, comparisons and CI exit codes. This package is prepared for local development and is not published by these commands.
