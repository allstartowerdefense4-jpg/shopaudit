# Contributing to ShopAudit

A small fixture that reproduces a false positive is a useful contribution. So is a fix instruction a merchant can follow without changing the wrong theme. See the [contribution ideas](docs/CONTRIBUTION_OPPORTUNITIES.md) for work that can be scoped to one pull request.

## Start with a clean checkout

1. Read the [code of conduct](CODE_OF_CONDUCT.md). Search [existing issues](https://github.com/allstartowerdefense4-jpg/shopaudit/issues) before proposing a larger change. Use [private reporting](SECURITY.md) for security issues.
2. Fork the project and clone your fork. Follow the [Windows](README.md#windows-powershell), [macOS](README.md#macos-terminal), or [Linux](README.md#linux-shell) setup from the repository root, skipping the clone step. Keep the pinned pnpm version and lockfile.
3. Create a topic branch from the intended base with `git switch -c fix/short-description`. Run `pnpm build` before testing so local package imports resolve. Rebuild after editing shared or core code.

## Work on one behavior

- **Rule:** use the [rule guide](docs/ADDING_RULES.md). Include a minimal public-HTML fixture and expected evidence. A heuristic must explain what a human should verify.
- **Web:** exercise narrow and wide layouts, keyboard-only navigation, dark and light themes, and loading, empty, cancellation, and error states. Use the labeled example report, not a customer's report, for screenshots.
- **CLI or library:** document option precedence, outputs, defaults, error handling, and compatibility. Preserve machine-readable output when progress is enabled.
- **Reports or scoring:** test incomplete data, hostile text, unavailable metrics, old report imports, and version differences. Explain any scoring change in [SCORING.md](docs/SCORING.md).
- **Documentation:** verify commands from the correct directory. Label illustrative data. Link to repo-relative paths, not a local filesystem.

Use fixtures or mocked requests for automated tests. Never add live-store credentials, paid API calls, customer data, or tests that depend on a remote shop. Do not reduce URL, redirect, robots, or request budget protections to pass a test.

## Verify the change

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm typecheck
pnpm lint
pnpm test
pnpm test:coverage
git diff --check
```

For a focused run use `pnpm exec vitest run packages/shared/tests/scoring.test.ts`. Format only files you changed, e.g. `pnpm exec prettier --write docs/SCORING.md`. With Chromium installed and a production build ready, run `pnpm test:e2e` for dashboard changes. See the [browser setup](docs/TROUBLESHOOTING.md#browser-checks-are-unavailable).

## Before opening a pull request

Inspect `git status --short` and `git diff --staged`. Exclude local reports, secrets, screenshots containing real merchant data, generated output, and unrelated formatting. Describe the original problem, your evidence, and how to reproduce the improvement. List checks you ran and any checks you couldn't run. Include a migration note when a consumer must change code or regenerate reports.

The repository's MIT license applies to contributions. Maintainers can use the [release checklist](docs/RELEASE_CHECKLIST.md) to review a candidate without publishing it.
