import { expect, it } from "vitest";
import { ALL_AUDIT_RULES, parseHtmlPage, runRule, type AuditContext } from "@shopaudit/core";

const product = "https://store.example/products/travel-bag";
const requested = "9223372036854775807";
const alternate = "9223372036854775808";
const campaign = product + "?variant=" + requested;
const rule = ALL_AUDIT_RULES.find((r) => r.id === "shopify-variant-id")!;
const form = (control: string) => '<form id="primary" action="/cart/add">' + control + "</form>";
const hidden = (id: string) => '<input type="hidden" name="id" value="' + id + '">';

function evaluate(body: string, targetUrl = campaign, finalUrl = targetUrl) {
  const html = "<html><body><main>" + body + "</main></body></html>";
  const page = parseHtmlPage({
    url: targetUrl,
    finalUrl,
    status: 200,
    headers: { "content-type": "text/html" },
    body: html,
    byteLength: Buffer.byteLength(html),
    durationMs: 12,
    redirected: targetUrl !== finalUrl,
  });
  return runRule({ targetUrl, finalUrl, pages: [page] } as AuditContext, rule);
}

it("matches precise string IDs and excludes the cross-sell form", async () => {
  const crossSell =
    "<product-recommendations>" + form(hidden(alternate)) + "</product-recommendations>";
  expect(await evaluate(form(hidden(requested)) + crossSell)).toMatchObject({
    status: "pass",
    checkedCount: 1,
    passRatio: 1,
  });
});

it("does not treat another option as selected", async () => {
  const select =
    '<select name="id"><option value="' +
    requested +
    '">A</option><option selected value="' +
    alternate +
    '">B</option></select>';
  const result = await evaluate(form(select));
  expect(result).toMatchObject({
    status: "fail",
    failedCount: 1,
    checkedCount: 1,
    passRatio: 0,
    manualReviewRequired: true,
  });
  expect(result.evidence[0].detail).toContain("No form was submitted");
});

it("recognizes an explicitly associated control outside the primary form", async () => {
  expect(
    await evaluate(form("") + hidden(requested).replace("<input", '<input form="primary"')),
  ).toMatchObject({ status: "pass" });
});

it.each([
  ["JS-only", "<product-form></product-form>"],
  [
    "multiple forms",
    form(hidden(requested)) + '<form action="/cart/add">' + hidden(alternate) + "</form>",
  ],
  ["conflicting controls", form(hidden(requested) + hidden(alternate))],
  ["disabled control", form(hidden(requested).replace("<input", "<input disabled"))],
  [
    "implicit selection",
    form('<select name="id"><option value="' + requested + '">A</option></select>'),
  ],
])("uses unknown for %s", async (_label, body) => {
  expect(await evaluate(body)).toMatchObject({
    status: "unknown",
    checkedCount: 0,
    manualReviewRequired: true,
  });
});

it("uses unknown when a redirect drops the variant or the request has duplicates", async () => {
  expect(await evaluate(form(hidden(alternate)), campaign, product)).toMatchObject({
    status: "unknown",
  });
  expect(await evaluate(form(hidden(requested)), campaign + "&variant=" + requested)).toMatchObject(
    { status: "unknown" },
  );
});

it("keeps the existing no-parameter behavior", async () => {
  expect(await evaluate(form(hidden(alternate)), product)).toMatchObject({ status: "pass" });
  expect(await evaluate(form(""), product)).toMatchObject({ status: "fail" });
});
