# Running ShopAudit privately

ShopAudit accepts a URL and makes requests from the machine running the audit. The default deployment is a **local tool**, not an anonymous public scanning endpoint. Do not publish the dashboard or API directly to the internet.

## Local production server

Follow the [source setup](../README.md#install-from-source) first. From the workspace root:

```sh
pnpm build
pnpm --filter @shopaudit/web start
```

The start script binds to `127.0.0.1`. Visit [the local health endpoint](http://127.0.0.1:3000/api/health) and then [the dashboard](http://127.0.0.1:3000). Open the example report before sending a real request. Keep development and production servers separate; stop one before rebuilding.

## Docker

From the directory containing [docker-compose.yml](../docker-compose.yml):

```sh
docker compose up --build
```

In another terminal use `docker compose ps` to inspect the service. Stop it with `docker compose down`. Alternatively, without Compose:

```sh
docker build -t shopaudit-web .
docker run --rm -p 127.0.0.1:3000:3000 shopaudit-web
```

The container listens on all **container** interfaces so the loopback host mapping works. Do not replace the host binding with `-p 3000:3000`. The default [Dockerfile](../Dockerfile) does not install Chromium; browser-dependent checks can be unknown. Use native setup for those measurements unless you maintain a separately isolated browser image.

## Configuration

| Setting                 | Default | Effect                                                                                                                                                       |
| ----------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `PAGESPEED_API_KEY`     | Unset   | Enables an external PageSpeed request for the audited URL. Use a private runtime secret, not a build argument, client variable, or committed file.           |
| `SHOPAUDIT_TRUST_PROXY` | Unset   | Only `1` opts into a valid `X-Real-IP` address for audit rate limiting. Use only behind a trusted edge that overwrites that header and blocks direct access. |

By default the audit endpoint shares a local rate-limit bucket of six requests per minute per process. This is neither authentication nor a distributed quota. A disconnected client or a proxy timeout may occur before worker cleanup is complete. Don't rely on an HTTP timeout alone as a resource limit.

## If a team needs remote access

- Require authentication and authorization for **all** audit and export routes. Use TLS and an explicit allowlist of storefronts the team has permission to inspect.
- Isolate the service from sensitive networks and credentials. Deny private, reserved, and metadata destinations at the network boundary for HTTP **and** browser traffic. In-app checks and Docker port bindings don't enforce outbound isolation.
- Limit concurrent audits, request size, per-user usage, CPU, memory, process count, and task duration. Apply limits across instances. Restrict browser workers and use a maintained browser sandbox.
- Support long requests and unbuffered NDJSON responses at the proxy. Preserve disconnect signals. Test cancellation on the actual deployment path.
- Don't log complete URLs, request bodies, tokens, report evidence, or API keys. Restrict artifact access and define how long reports may be retained. Browser history is local to each profile and origin, not a server backup.

## Verification and rollback

Record the commit or image digest and runtime settings without secrets. Verify health, opening an example, a permitted small audit, cancellation, and a report download. Check that browser-unavailable behavior is expected in the chosen environment. If a regression occurs, restore the last verified image or checkout and settings; import a reviewed backup only if the report format is compatible.

See [API limits](API.md), [troubleshooting](TROUBLESHOOTING.md), and [security](../SECURITY.md).
