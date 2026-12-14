import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EXAMPLE_SAMPLE_REPORT as report } from "../src/lib/sampleReport";
import {
  AuditReportSchema,
  loadAuditHistory,
  mergeHistory,
  parseImport,
  saveAuditHistory,
} from "../src/lib/history";
import { readAuditResponse } from "../src/components/auditStream";
import { fixGuide, plan } from "../src/components/fixGuide";

afterEach(() => vi.unstubAllGlobals());

describe("report history", () => {
  it("imports the documented JSON example and accepts pre-N/A reports", () => {
    const contents = readFileSync(
      new URL("../../../examples/sample-report.json", import.meta.url),
      "utf8",
    );
    expect(parseImport(contents)[0].report).toEqual(report);
    const legacy = structuredClone(report);
    delete legacy.score.countsByStatus.not_applicable;
    expect(parseImport(JSON.stringify([legacy]))).toEqual([{ report: legacy }]);
  });
  it("persists names and completion without mutating reports or overwriting duplicates", () => {
    let raw: string | null = null;
    const storage = {
      getItem: () => raw,
      setItem: (_: string, s: string) => {
        raw = s;
      },
      removeItem: () => {
        raw = null;
      },
    };
    vi.stubGlobal("window", { localStorage: storage });
    const original = { report, name: "Pre-launch", completed: [report.rules[1].id] };
    const merged = mergeHistory([original], [{ report }, { report: { ...report, id: "second" } }]);
    expect(merged).toHaveLength(2);
    saveAuditHistory(merged);
    expect(loadAuditHistory()[1]).toEqual(original);
    saveAuditHistory([]);
    expect(loadAuditHistory()).toEqual([]);
  });
  it("refuses invalid backups without erasing older saved reports", () => {
    expect(() => parseImport("{")).toThrow("Nothing was imported");
    expect(() => parseImport(JSON.stringify([{ report }, { report }]))).toThrow();
    expect(() => parseImport(JSON.stringify([{ report }, { report: { id: "broken" } }]))).toThrow();
    const setItem = vi.fn(() => {
      throw new Error("Quota exceeded");
    });
    vi.stubGlobal("window", { localStorage: { setItem } });
    expect(() => saveAuditHistory([{ report }])).toThrow("Quota exceeded");
    expect(setItem).toHaveBeenCalledOnce();
  });
  it("drops unknown properties, rejects active URL schemes and duplicate rule IDs", () => {
    expect(AuditReportSchema.parse({ ...report, pageSpeedApiKey: "example" })).not.toHaveProperty(
      "pageSpeedApiKey",
    );
    expect(
      AuditReportSchema.safeParse({
        ...report,
        rules: [{ ...report.rules[0], docsUrl: "javascript:void(0)" }],
      }).success,
    ).toBe(false);
    expect(
      AuditReportSchema.safeParse({ ...report, rules: [...report.rules, report.rules[0]] }).success,
    ).toBe(false);
    expect(
      AuditReportSchema.safeParse({ ...report, finalUrl: "https://user:password@shop.example" })
        .success,
    ).toBe(false);
  });
  it("preserves optional field data and bounded inventories without creating missing samples", () => {
    const extended = {
      ...report,
      coreWebVitals: { ...report.coreWebVitals, field: { scope: "origin", cls: 0.05 } },
      inventory: {
        products: [],
        images: [],
        brokenLinks: [],
        previewPages: [
          {
            url: report.finalUrl,
            title: "Example",
            description: null,
            socialTitle: null,
            socialDescription: null,
            socialImage: null,
          },
        ],
      },
      resourceTotals: [
        {
          pageUrl: report.finalUrl,
          observedRequests: 2,
          measuredRequests: 0,
          measuredTransferBytes: null,
          thirdPartyMeasuredBytes: null,
          byType: { document: 0, script: 0, style: 0, image: 0, font: 0, other: 0 },
        },
      ],
    };
    expect(AuditReportSchema.parse(extended)).toEqual(extended);
  });
});

describe("streamed audit", () => {
  it("decodes split UTF-8 progress and a final result without a newline", async () => {
    const event = { stage: "sitemap", message: "Vérification du plan" };
    const bytes = new TextEncoder().encode(
      JSON.stringify({ type: "progress", event }) +
        "\n\n" +
        JSON.stringify({ type: "result", report }),
    );
    const split = bytes.indexOf(195) + 1;
    const stream = new ReadableStream({
      start(c) {
        c.enqueue(bytes.slice(0, split));
        c.enqueue(bytes.slice(split));
        c.close();
      },
    });
    const received = vi.fn();
    await expect(
      readAuditResponse(new Response(stream), new AbortController().signal, received),
    ).resolves.toEqual(report);
    expect(received).toHaveBeenCalledExactlyOnceWith(event);
  });
  it("cancels the pending stream instead of saving an incomplete report", async () => {
    const controller = new AbortController();
    const cancel = vi.fn();
    const response = new Response(new ReadableStream({ cancel }));
    const pending = readAuditResponse(response, controller.signal, vi.fn());
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
    expect(cancel).toHaveBeenCalledOnce();
  });
  it.each([
    [new Response('{"error":"Try later"}', { status: 429 }), "Try later"],
    [new Response('{"type":"error","error":"Store blocked"}'), "Store blocked"],
    [new Response('{"type":"result","report":{}}'), "incomplete"],
    [new Response(""), "before a report"],
    [new Response("{"), "interrupted"],
  ])("rejects failed or malformed responses", async (response, error) => {
    await expect(
      readAuditResponse(response, new AbortController().signal, vi.fn()),
    ).rejects.toThrow(error);
  });
});

describe("fix plan", () => {
  it("orders prerequisites before dependent failed checks, never presenting unknowns as failures", () => {
    const failed = report.rules[1];
    const syntax = { ...failed, id: "seo-json-ld-syntax", severity: "low" as const };
    const unknown = { ...failed, id: "unknown", status: "unknown" as const };
    expect(plan([failed, report.rules[0], syntax, unknown])).toEqual([syntax, failed]);
    expect(fixGuide(failed).example).toContain("structured_data");
    expect(fixGuide({ ...failed, id: "constructor" }).verify).toBeTruthy();
  });
});
