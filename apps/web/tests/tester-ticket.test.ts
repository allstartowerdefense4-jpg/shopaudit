import { expect, it } from "vitest";
import { ALL_AUDIT_RULES } from "@shopaudit/core";
import type { AuditReport, RuleResult } from "@shopaudit/shared";
import { EXAMPLE_SAMPLE_REPORT } from "../src/lib/sampleReport";
import { buildTesterTicket } from "../src/lib/testerTicket";
import { TICKET_RULE_IDS } from "../src/lib/ticketRuleIds";

it("tracks the exact built-in rule registry without importing server code into the browser", () => {
  expect([...TICKET_RULE_IDS].sort()).toEqual(ALL_AUDIT_RULES.map((r) => r.id).sort());
});

it("copies only allowlisted values despite nested report text and identifiers", () => {
  const marker = "PRIVATE-leak-123";
  const report = structuredClone(EXAMPLE_SAMPLE_REPORT);
  const rule = report.rules[1];
  report.id = marker;
  report.version = marker;
  report.targetUrl = "https://" + marker + ".example";
  report.createdAt = marker;
  report.shopify.shopDomain = marker;
  report.crawl.playwrightSkippedReason = marker;
  report.pages[1].title = marker;
  rule.id = "shopify-offer-prices";
  rule.name = marker;
  rule.summary = marker;
  rule.evidence = [
    { url: marker, detail: marker, value: marker, element: marker, selector: marker },
  ];
  rule.fixSteps = [marker];
  rule.recommendation = marker;

  expect(buildTesterTicket(report, rule)).toBe(
    [
      "ShopAudit tester ticket",
      "Build revision: unknown",
      "Rule: shopify-offer-prices",
      "Reported status: fail",
      "Affected page type: product",
      "Scan mode: unknown",
      "Browser check (reported): not used",
      "Synthetic fixture: packages/core/tests/offer-price-comparison.test.ts",
      "",
      "Reproduction steps (use a synthetic or authorized example):",
      "1. ",
      "2. ",
      "",
      "Expected result:",
      "",
      "Observed result:",
      "",
    ].join("\n"),
  );
});

it("rejects custom and injected rule IDs and invalid statuses", () => {
  const report = EXAMPLE_SAMPLE_REPORT;
  const rule = report.rules[1];
  expect(buildTesterTicket(report, { ...rule, id: "custom-private-store" })).toBeNull();
  expect(buildTesterTicket(report, { ...rule, id: "shopify-offer-prices\nPRIVATE" })).toBeNull();
  expect(
    buildTesterTicket(report, { ...rule, status: "fail\nPRIVATE" } as unknown as RuleResult),
  ).toBeNull();
});

it("does not echo unrecognized page or browser values; unknown mode stays explicit", () => {
  const report = structuredClone(EXAMPLE_SAMPLE_REPORT);
  report.pages[1].pageType = "private" as AuditReport["pages"][number]["pageType"];
  report.crawl.playwrightUsed = "private" as unknown as boolean;
  const ticket = buildTesterTicket(report, report.rules[1]);
  expect(ticket).toContain("Affected page type: unknown");
  expect(ticket).toContain("Browser check (reported): unknown");
  expect(ticket).not.toContain("private");
  expect(ticket).toContain("Scan mode: unknown");
});

it("reports mixed affected page types and does not guess when evidence is absent", () => {
  const report = structuredClone(EXAMPLE_SAMPLE_REPORT);
  const rule = report.rules[1];
  rule.affectedUrls = report.pages.map((p) => p.url);
  expect(buildTesterTicket(report, rule)).toContain("Affected page type: mixed");
  rule.affectedUrls = ["https://elsewhere.example"];
  expect(buildTesterTicket(report, rule)).toContain("Affected page type: unknown");
});
