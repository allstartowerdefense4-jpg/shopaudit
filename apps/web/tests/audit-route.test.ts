import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { runStoreAudit } from "@shopaudit/core";
import { POST } from "../src/app/api/audit/route";

vi.mock("@shopaudit/core", () => ({ runStoreAudit: vi.fn() }));

function request(body: unknown, stream = false) {
  return new NextRequest(`http://localhost/api/audit${stream ? "?stream=1" : ""}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("audit route contract", () => {
  beforeEach(() => vi.resetAllMocks());

  it("rejects invalid options without starting an audit", async () => {
    const res = await POST(request({ url: "https://example.com", mode: "quick", maxPages: 6 }));
    expect(res.status).toBe(400);
    expect(runStoreAudit).not.toHaveBeenCalled();
  });

  it("passes input controls to the deterministic JSON response", async () => {
    const result = { id: "fixture" } as Awaited<ReturnType<typeof runStoreAudit>>;
    vi.mocked(runStoreAudit).mockResolvedValue(result);
    const res = await POST(
      request({
        url: "https://example.com",
        mode: "quick",
        categories: ["seo"],
        useBrowser: false,
      }),
    );
    expect(await res.json()).toEqual({ report: result });
    expect(runStoreAudit).toHaveBeenCalledWith(
      "https://example.com",
      expect.objectContaining({
        mode: "quick",
        useBrowser: false,
        categories: ["seo"],
      }),
    );
  });

  it("stops audit work when the NDJSON consumer cancels", async () => {
    let seen: AbortSignal | undefined;
    vi.mocked(runStoreAudit).mockImplementation(async (_url, options) => {
      seen = options?.signal;
      options?.onProgress?.({ stage: "validating", message: "fixture progress" });
      return new Promise((_, reject) => {
        seen?.addEventListener("abort", () => reject(seen?.reason), { once: true });
      });
    });
    const res = await POST(request({ url: "https://example.com" }, true));
    expect(res.headers.get("content-type")).toMatch(/ndjson/);
    const reader = res.body!.getReader();
    const { value } = await reader.read();
    expect(new TextDecoder().decode(value)).toContain('"type":"progress"');
    await reader.cancel("fixture canceled");
    expect(seen?.aborted).toBe(true);
  });
});
