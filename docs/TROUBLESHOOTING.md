# Troubleshooting ShopAudit

## Installation fails

Run `node --version`, `npm --version`, and `pnpm --version` in the same terminal. Use a current Node.js 24 patch and the package manager named in [package.json](../package.json). Run all commands from the directory containing `pnpm-workspace.yaml`.

- **PowerShell refuses a script:** use `npm.cmd` and `pnpm.cmd`, not an execution-policy change.
- **Global install fails with permissions:** use a user-owned Node installation. Alternatively, prefix each pnpm command with `npx --yes pnpm@12.29.0` in place of `pnpm`.
- **Frozen lockfile mismatch:** check that the workspace manifests and lockfile came from the same revision. Don't delete the lockfile or bypass the frozen check to hide a mismatch.
- **Missing module or stale types:** stop the dev server and run `pnpm install --frozen-lockfile` then `pnpm build`. The web app and CLI import compiled workspace packages.

## The dashboard won't open

Check the port printed in the terminal. Don't run Docker, dev, and production servers on the same port. To use a different port for development, run `pnpm --filter @shopaudit/web exec next dev --hostname 127.0.0.1 --port 3001`. Open [the health endpoint](http://127.0.0.1:3000/api/health) on the selected port. An OK response checks the server, not whether it can reach a store or launch Chromium.

If you changed the host or port, your old reports remain under the original browser origin. Return to that origin to export them first.

## Browser checks are unavailable

Install the matching Playwright browser under the same user account and environment that runs the app:

```sh
pnpm --filter @shopaudit/core exec playwright install --only-shell chromium
```

On supported Linux systems where required libraries are missing, review the system packages involved before using `pnpm --filter @shopaudit/core exec playwright install --with-deps --only-shell chromium`. This can require administrator approval. A host browser installation doesn't add Chromium inside Docker. The default image intentionally omits it.

Retry with browser checks enabled, or select HTTP-only mode (`--no-browser` in the CLI). A missing browser is a coverage limitation, not a store failure. See the report's limitations before comparing scores.

## A crawl stops early or returns no product pages

Use the canonical public homepage, with no credentials or preview token. Check the reported final URL, HTTP statuses, robots policy, blocked URLs, and page limit. A password wall, bot challenge, redirects, or a JavaScript-only catalog can reduce coverage. Do not bypass access controls. If access is permitted, try Standard mode for a larger sample.

## A request fails

| Symptom                           | Next step                                                                                                                       |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Invalid URL or HTTP 400           | Submit a public HTTP(S) URL and check the [request schema](API.md). Don't add unrecognized fields.                              |
| HTTP 415                          | Set `Content-Type: application/json`.                                                                                           |
| HTTP 429                          | Stop retries and wait for the `Retry-After` interval. Local requests can share the same budget.                                 |
| Progress arrives all at once      | Test directly on loopback. A proxy may buffer the NDJSON stream.                                                                |
| Store is slow or audit times out  | Lower the page limit, disable browser checks, and check network access from the audit process.                                  |
| Only PageSpeed values are missing | Verify key configuration and quota without printing the key. Some URLs lack field data. A local Chromium run is not field data. |

## History is missing or import fails

Use the same browser, profile, protocol, host, and port. Private windows, blocked storage, and cleared site data affect saved reports. Export a JSON backup before removing anything. If browser storage is full, move older entries to a private backup, then remove them from history. Import only a complete ShopAudit JSON report or history backup, not a CLI summary or CSV.

Still stuck? See [support](../SUPPORT.md) for how to share a safe reproduction.
