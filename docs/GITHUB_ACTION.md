# ShopAudit in Shopify theme CI

Add ShopAudit after your workflow has a **public HTTP(S)** theme preview URL. Password-gated storefronts are not supported. Use a pinned commit SHA from your ShopAudit fork or published repository; no npm publication is required.

```yaml
permissions:
  contents: read
# Add these steps to the job that creates the public preview.
steps:
  - name: Audit theme preview
    id: shopaudit
    uses: YOUR-ORG/ShopAudit@PINNED-COMMIT-SHA
    with:
      url: ${{ steps.preview.outputs.url }}
      max-pages: "5"
      fail-on: critical
  - name: Upload ShopAudit report
    if: ${{ always() && steps.shopaudit.outputs.report-path != '' }}
    uses: actions/upload-artifact@v4
    with:
      name: shopaudit-report
      path: ${{ steps.shopaudit.outputs.report-path }}
```

- Leave `fail-on` empty for a report-only run. Set it to `critical`, `high`, `medium`, or `low` to fail on findings at that severity or above. A report is still available when the severity gate fails.
- Set `browser: "true"` to install Chromium and enable runtime accessibility and performance checks. By default these checks are skipped to keep CI lighter; unmeasured rules remain unknown.
- The action builds the CLI from its checked-out source with the lockfile and exposes `report-path` for artifact upload. It does not publish or modify the storefront.
- To exercise the wrapper in the ShopAudit repository, run **ShopAudit action smoke test** from the Actions tab after pushing it, then supply the public URL.
