import { NextRequest, NextResponse } from "next/server";
import { exportReportToPdf } from "@shopaudit/core";
import { AuditReportSchema } from "@/lib/history";
import { acceptsJson, readBoundedJson, RequestBodyTooLarge } from "@/lib/requestJson";
import { z } from "zod";

export const runtime = "nodejs";
const input = z.object({ report: AuditReportSchema }).strict();
const maxBodyBytes = 5 * 1024 * 1024;

export async function POST(req: NextRequest) {
  if (!acceptsJson(req)) {
    return NextResponse.json({ error: "Use an application/json request body." }, { status: 415 });
  }

  let request: z.infer<typeof input>;
  try {
    request = input.parse(await readBoundedJson(req, maxBodyBytes));
  } catch (err) {
    const oversized = err instanceof RequestBodyTooLarge;
    return NextResponse.json(
      { error: oversized ? "Report is too large to export." : "Invalid AuditReport payload." },
      { status: oversized ? 413 : 400 },
    );
  }
  try {
    const pdfBuffer = await exportReportToPdf(request.report);
    const host = new URL(request.report.finalUrl).hostname.replace(/[^a-zA-Z0-9.-]/g, "_");
    return new Response(new Uint8Array(pdfBuffer), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="shopaudit-${host}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return NextResponse.json({ error: "Could not generate this PDF." }, { status: 500 });
  }
}
