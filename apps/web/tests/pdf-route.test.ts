import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "../src/app/api/export/pdf/route";
import { EXAMPLE_SAMPLE_REPORT } from "../src/lib/sampleReport";

function request(body: unknown) {
  return new NextRequest("http://localhost/api/export/pdf", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("PDF export route", () => {
  it("returns a helpful client error for an incomplete report", async () => {
    const res = await POST(request({ report: { rules: [], score: {} } }));
    expect(res.status).toBe(400);
  });

  it("exports the validated illustrative report as a real PDF", async () => {
    const res = await POST(request({ report: EXAMPLE_SAMPLE_REPORT }));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/pdf");
    expect(
      Buffer.from(await res.arrayBuffer())
        .subarray(0, 5)
        .toString("ascii"),
    ).toBe("%PDF-");
  });
});
