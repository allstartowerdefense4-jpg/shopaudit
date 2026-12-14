# Reviewing a release candidate

A candidate is a set of **local install archives for review**. Building one does not create a tag, merge code, publish an npm package, deploy a site, or announce a release.

## 1. Verify a specific revision

- Review the diff and record the commit SHA. Use a clean checkout without local reports, environment files, or private fixtures. Confirm the intended release scope with the maintainers.
- Follow the [installation guide](../README.md#install-from-source). Run `pnpm install --frozen-lockfile`, `pnpm build`, `pnpm typecheck`, `pnpm lint`, `pnpm docs:check`, and `pnpm test:coverage`.
- Check formatting on changed files. Install the matching Playwright Chromium shell, run `pnpm test:e2e`, and inspect the labeled example at narrow and wide widths in both themes.
- Verify the CLI help, error exit codes, and an approved fixture flow. Check report version compatibility, links, and output in a PDF viewer, spreadsheet, and browser. Don't upload private reports as test artifacts.
- Where supported, build the Docker image, check the health endpoint, and confirm the expected behavior without Chromium. Record any skipped platform checks.

## 2. Inspect package archives

From the repository root, choose an empty output directory **outside the checkout**. On macOS or Linux:

```sh
out="$(mktemp -d)"
for package in shared core cli; do
  pnpm --dir "packages/$package" pack --pack-destination "$out"
done
for archive in "$out"/*.tgz; do tar -tzf "$archive"; done
```

On Windows PowerShell:

```powershell
$out = Join-Path $env:TEMP ([guid]::NewGuid().ToString())
New-Item -ItemType Directory -Path $out | Out-Null
foreach ($package in 'shared', 'core', 'cli') {
  pnpm.cmd --dir "packages/$package" pack --pack-destination $out
  if ($LASTEXITCODE -ne 0) { throw "Packing failed for $package" }
}
Get-ChildItem $out -Filter *.tgz | ForEach-Object { tar -tf $_.FullName }
```

Each archive must contain only its package manifest, README, license, and compiled distribution. Confirm the entry points exist, workspace dependency ranges were resolved, and there are no local paths, secrets, customer information, or temporary files. Test the three local tarballs together in an empty project before considering publication. A passing in-repo build alone doesn't prove the packaged CLI works.

## 3. Optional GitHub dry run

The [manual preparation workflow](../.github/workflows/prepare-release.yml) uses read-only repository permissions. Once available on the default branch, choose **Actions → Prepare release candidate → Run workflow** and select the reviewed ref. GitHub requires a [workflow dispatch definition on the default branch](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#workflow_dispatch). For a feature branch before that point, use the local procedure above.

After checks pass, the workflow uploads only the three validated archives, `COMMIT`, and `SHA256SUMS` as a seven-day workflow artifact. Check the SHA against the intended revision and verify checksums after download. Artifacts can be visible to others with repository access. Use only a reviewed revision.

## 4. Document the decision

Update [CHANGELOG.md](../CHANGELOG.md) with user-visible changes, compatibility notes, known limits, and any migration steps. Check that examples match the current schema. Record the tested platforms and open issues. Treat publishing as a separate owner decision requiring package-name ownership, access, and release review.
