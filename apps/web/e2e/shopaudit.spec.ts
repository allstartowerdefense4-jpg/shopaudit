import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";

const screenshotDir = process.env.SHOPAUDIT_SCREENSHOT_DIR;

test("desktop landing and labeled sample report work by keyboard", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.goto("/");
  const url = page.getByLabel("Public Shopify store URL");
  await expect(url).toBeVisible();
  await url.focus();
  await expect(url).toBeFocused();
  await page.getByRole("heading", { level: 1 }).waitFor();
  if (screenshotDir) {
    mkdirSync(screenshotDir, { recursive: true });
    await page.screenshot({
      path: join(screenshotDir, "landing-desktop.png"),
      fullPage: false,
      animations: "disabled",
    });
  }
  await page.getByRole("button", { name: "Open example report" }).focus();
  await page.keyboard.press("Enter");
  const report = page.getByRole("region", { name: "Audit report results" });
  await expect(report).toBeVisible();
  await expect(report.getByText(/illustrative|sample/i).first()).toBeVisible();
});

test("mobile navigation and report fit the viewport", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const menu = page.getByRole("button", { name: "Open navigation" });
  await menu.click();
  await expect(page.getByRole("navigation", { name: "Mobile" })).toBeVisible();
  await page.getByRole("button", { name: "Close navigation" }).click();
  await page.getByRole("button", { name: "Open example report" }).click();
  const report = page.getByRole("region", { name: "Audit report results" });
  await expect(report).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 1,
  );
  expect(overflow).toBe(false);
  if (screenshotDir) {
    await page.getByRole("button", { name: "Switch to dark mode" }).click();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await report.scrollIntoViewIfNeeded();
    await page.screenshot({
      path: join(screenshotDir, "sample-dashboard-mobile.png"),
      fullPage: false,
      animations: "disabled",
    });
  }
});

test("the UI can cancel an in-flight audit and offer retry", async ({ page }) => {
  let release: (() => void) | undefined;
  const waitForRelease = new Promise<void>((resolve) => {
    release = resolve;
  });
  let started: (() => void) | undefined;
  const reachedRoute = new Promise<void>((resolve) => {
    started = resolve;
  });
  await page.route("**/api/audit?stream=1", async (route) => {
    started?.();
    await waitForRelease;
    await route.abort().catch(() => {});
  });
  await page.goto("/");
  await page.getByLabel("Public Shopify store URL").fill("https://example.com");
  await page.getByRole("button", { name: "Run audit" }).click();
  await reachedRoute;
  try {
    await page.getByRole("button", { name: "Cancel audit" }).click();
    await expect(page.getByText(/audit cancel(?:l)?ed/i).first()).toBeVisible();
    await expect(page.getByRole("button", { name: /retry/i })).toBeVisible();
  } finally {
    release?.();
  }
});

test("saved report imports and theme preference survive a page reload", async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 1000 });
  await page.goto("/");
  await page.getByRole("button", { name: "Switch to dark mode" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.getByRole("button", { name: /History \(0\)/ }).click();
  const panel = page.getByRole("region", { name: "Local audit history" });
  await panel.getByLabel("Import JSON file").setInputFiles("examples/sample-report.json");
  await expect(panel.getByText(/Imported 1 report/)).toBeVisible();
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.getByRole("button", { name: /History \(1\)/ }).click();
  await expect(panel.getByRole("button", { name: /rename/i })).toBeVisible();
});

test("tester ticket previews and copies only safe fields, with manual fallback", async ({
  page,
}) => {
  await page.addInitScript(() => {
    let value = "";
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          value = text;
        },
        readText: async () => value,
      },
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Open example report" }).click();
  await page.getByRole("button", { name: /Product Structured Data & Availability Schema/ }).click();
  await page.getByText("Privacy-safe tester ticket", { exact: true }).click();
  const preview = page.getByLabel("Tester ticket preview");
  const text = await preview.inputValue();
  expect(text).toContain("Rule: shopify-product-schema");
  expect(text).not.toContain("example-store.myshopify.com");
  expect(text).not.toContain("offers.availability");
  const button = page.getByRole("button", { name: "Copy tester ticket" });
  await button.click();
  await expect(page.getByText("Copied", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(text);
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async () => {
          throw new Error("Denied");
        },
      },
    });
  });
  await button.click();
  await expect(page.getByText("Select and copy the text manually.")).toBeVisible();
  await expect(preview).toHaveValue(text);
  await preview.selectText();
  expect(
    await preview.evaluate((element: HTMLTextAreaElement) =>
      element.value.slice(element.selectionStart, element.selectionEnd),
    ),
  ).toBe(text);
});
