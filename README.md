<img src="docs/shopaudit.svg" alt="" width="64" height="64">

# ShopAudit

Find storefront problems before you ship a Shopify theme change. ShopAudit samples public pages, shows the evidence behind each finding, and suggests fixes. Run it locally as a dashboard, a command-line tool, or a TypeScript library. No Shopify Admin login, database, or paid API is required.

[Quick start](#quick-start) · [Example JSON](examples/sample-report.json) · [CLI](docs/CLI.md) · [API](docs/API.md) · [Contribute](CONTRIBUTING.md)

<img src="docs/screenshots/landing-desktop.png" width="720" alt="ShopAudit landing page with a storefront URL field and illustrative category scores">

[Mobile dashboard screenshot](docs/screenshots/sample-dashboard-mobile.png) · Both screenshots show the running app with illustrative sample data, not a merchant audit.

## Quick start

With **Git** and **Docker Compose** installed, choose one checkout.

**Default version (`main`):**

```sh
git clone https://github.com/allstartowerdefense4-jpg/shopaudit.git
cd shopaudit
docker compose up --build
```

**Testing the platform upgrade?** Use this instead. A plain clone checks out `main`, not the candidate shown in the screenshots.

```sh
git clone --branch feature/shopaudit-platform-upgrade https://github.com/allstartowerdefense4-jpg/shopaudit.git shopaudit-candidate
cd shopaudit-candidate
docker compose up --build
```

Open [127.0.0.1:3000](http://127.0.0.1:3000). Stop with Ctrl+C, then run `docker compose down` before starting the other version on the same port. The Docker image omits Chromium. For browser measurements, use the source setup below.

### Try the candidate before sending traffic

Select **Open example report** to explore sample data without contacting a storefront. For a live audit, use only a public store you own or have permission to check.

1. Paste the exact public storefront URL buyers land on from your bio or DM, not the social network's redirect link. An unlisted product may open by direct link even if a scan starting at the homepage never finds it in links or the sitemap.
2. In **Audit options**, choose **Quick** (up to five pages). In Docker, turn off **Run Chromium and axe checks**. Select **Run audit**.
3. Open a finding and check its evidence against the affected page. After a fix, rerun the same URL with the same settings in the same browser. In **Compare**, select the pre-fix audit as your baseline. Confirm the check passed on the affected page; an unmeasured result isn't proof of a fix.

Before launch, compare the product page and linked shipping policy for the same destination. Check whether an estimate is business or calendar days, whether it includes processing, and whether any free-shipping threshold or regional exception is stated in both places. Verify rates, delivery coverage, and the price buyers will actually pay separately in your store settings or test checkout. A reachable policy link is not proof that these details agree.

For a sale, check the sale and compare-at price for the same product option and market in your storefront preview. ShopAudit can flag an inverted explicit strikethrough/active price pair within one structured-data offer in the same currency; ambiguous pairs require manual review. A markup pass is not proof of the displayed sale or the amount charged at checkout.

### Share a finding with a maintainer

Open a built-in finding, expand **Privacy-safe tester ticket**, and preview the exact text before selecting **Copy tester ticket**. If clipboard access is denied, select and copy the preview manually. This local-only ticket excludes storefront URLs, report text, raw evidence, titles, identifiers and timestamps. The build revision and scan mode are explicitly unknown because imported reports do not establish them. Fill in reproduction steps and expected/observed results with synthetic or authorized examples, and review your edits before sharing. This is not a report anonymizer; ordinary JSON, evidence and fix exports may contain storefront details.

## Install from source

Use Git and a current patch of Node.js 24 with npm. Use the pnpm version pinned in the checkout's [package.json](package.json); don't substitute `npm install` for the workspace install.

**Pick a checkout first.** To try the dashboard and example shown above, run these commands in PowerShell, macOS Terminal or a Linux shell:

```sh
git clone --branch feature/shopaudit-platform-upgrade https://github.com/allstartowerdefense4-jpg/shopaudit.git shopaudit-candidate
cd shopaudit-candidate
git branch --show-current
git rev-parse HEAD
```

The branch should be `feature/shopaudit-platform-upgrade`. If you're testing a particular change, compare the printed commit with the revision you were given **before installing dependencies**. For the default release instead, use `git clone https://github.com/allstartowerdefense4-jpg/shopaudit.git` and `cd shopaudit`; the branch should be `main`. If you already have a checkout, run the two Git checks there. A matching package version alone does not identify the branch.

From that same directory, follow the commands for your operating system. If `pnpm --version` (`pnpm.cmd --version` on Windows) already prints `12.29.0`, skip the global pnpm installation step.

### Windows (PowerShell)

```powershell
node --version
npm.cmd install --global pnpm@12.29.0
pnpm.cmd install --frozen-lockfile
pnpm.cmd build
pnpm.cmd dev
```

If PowerShell blocks script shims, keep using `pnpm.cmd` in place of `pnpm` below. You don't need to change the system execution policy.

### macOS (Terminal)

Install Git and Node.js first. Use a user-owned Node installation so installing the package manager doesn't require elevated permissions.

```sh
node --version
npm install --global pnpm@12.29.0
pnpm install --frozen-lockfile
pnpm build
pnpm dev
```

### Linux (shell)

Check your distribution's Node.js version first. For optional browser checks, Chromium also needs system libraries; see [troubleshooting](docs/TROUBLESHOOTING.md).

```sh
node --version
npm install --global pnpm@12.29.0
pnpm install --frozen-lockfile
pnpm build
pnpm dev
```

Open [127.0.0.1:3000](http://127.0.0.1:3000) and select **Open example report** for a first-run check that does not crawl a store. For a local production run, stop development mode, run `pnpm build`, then `pnpm --filter @shopaudit/web start`. Build again after changing a workspace library.

To opt into headless Chromium timings and axe accessibility checks, run this in the same environment as the audit process:

```sh
pnpm --filter @shopaudit/core exec playwright install --only-shell chromium
```

## What gets checked?

| Category                                                | Examples                                                                                 | What to do next                                               |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| [SEO](docs/AUDIT_CATEGORIES.md#seo)                     | Duplicate metadata, canonical URLs, indexability, broken links, structured data          | Inspect the affected page source and any shared head snippet. |
| [Shopify](docs/AUDIT_CATEGORIES.md#shopify)             | Product offers, collection copy, policy links, responsive images                         | Check product data and theme output before changing either.   |
| [Performance](docs/AUDIT_CATEGORIES.md#performance)     | Image payloads, render-blocking resources, third-party scripts, optional browser timings | Measure a single change under comparable conditions.          |
| [Accessibility](docs/AUDIT_CATEGORIES.md#accessibility) | Labels, alt attributes, link names, document structure, optional axe findings            | Verify keyboard, focus, and screen reader behavior yourself.  |

**Reading the score:** SEO and Shopify each carry 30%, performance and accessibility 20% each. Severity weights apply within categories. Unmeasured and inapplicable checks don't cost points. Low coverage can hide issues even when a score is high. See the [formula and example](docs/SCORING.md).

## CLI and library

Run the built CLI from this checkout. Replace `https://store.example` with your own public URL; the example domain is intentionally not a live store.

```sh
node packages/cli/dist/index.js --help
node packages/cli/dist/index.js https://store.example --no-browser --max-pages 5 --output before.json
node packages/cli/dist/index.js https://store.example --no-browser --max-pages 5 --compare before.json
node packages/cli/dist/index.js https://store.example --output report.pdf
```

Use JSON to keep the full report, CSV for a spreadsheet, PDF for handoff, or Markdown and standalone HTML for review. See [CLI flags and exit codes](docs/CLI.md), the [GitHub Action](docs/GITHUB_ACTION.md), and [Shopify Theme Check integration](docs/THEME_CHECK.md). Keep reports out of public commits.

For a Node.js script, save this as `packages/cli/audit.mjs` in the built workspace, where `@shopaudit/core` is a declared dependency. Run `node packages/cli/audit.mjs https://store.example` with your URL substituted. No package download from npm is needed for these workspace imports.

```js
import { runStoreAudit } from "@shopaudit/core";

const url = process.argv[2];
if (!url) throw new Error("Pass the public URL of a storefront you manage.");

const report = await runStoreAudit(url, {
  mode: "quick",
  useBrowser: false,
  signal: AbortSignal.timeout(60_000),
});
console.log(report.score.overall ?? "Unscored", report.score.coveragePercent);
console.table(
  report.rules
    .filter((r) => r.status === "fail")
    .map((r) => ({
      rule: r.id,
      severity: r.severity,
      pages: r.affectedUrls.length,
    })),
);
```

## Privacy and limits

- Run locally or behind a trusted boundary. The dashboard sends your URL to the audit server, which contacts the storefront and may load third-party resources. Enabling Google PageSpeed Insights sends the target URL to Google. See [deployment](docs/DEPLOYMENT.md).
- History lives in this browser's local storage. Export a backup before clearing site data. Review evidence, URLs, and query strings before sharing reports. Never submit private preview tokens or customer data.
- ShopAudit samples public content, not your entire catalog. It doesn't sign in, validate payments or fulfillment, certify WCAG compliance, or guarantee search rankings. A browser run can differ from the initial HTML and from shoppers' devices.
- Network checks are not a sandbox. Do not expose an unrestricted audit endpoint. See [SECURITY.md](SECURITY.md).

## How it fits together

The [dashboard](apps/web) and [CLI](packages/cli) use the same [core engine](packages/core) to crawl, collect optional measurements, evaluate rules, and export reports. The [shared package](packages/shared) defines report types, scoring, URL checks, and comparisons. See [architecture](docs/ARCHITECTURE.md) and [HTTP and library APIs](docs/API.md).

## Help and development

- [FAQ](docs/FAQ.md) · [Troubleshooting](docs/TROUBLESHOOTING.md) · [Support](SUPPORT.md)
- [Contributing](CONTRIBUTING.md) · [Adding an audit rule](docs/ADDING_RULES.md) · [Contribution ideas](docs/CONTRIBUTION_OPPORTUNITIES.md)
- [Roadmap](ROADMAP.md) · [Changelog](CHANGELOG.md) · [Release checklist](docs/RELEASE_CHECKLIST.md)

ShopAudit is open source under the [MIT License](LICENSE).
