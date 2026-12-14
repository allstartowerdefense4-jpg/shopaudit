import { NextRequest, NextResponse } from "next/server";
import { exportReportToPdf } from "@shopaudit/core";
import type { AuditReport } from "@shopaudit/shared";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { report?: AuditReport };
    if (!body?.report || !Array.isArray(body.report.rules) || !body.report.score) {
      return NextResponse.json({ error: "Invalid AuditReport payload." }, { status: 400 });
    }

    const pdfBuffer = await exportReportToPdf(body.report);
    const host = (() => {
      try {
        return new URL(body.report.finalUrl).hostname.replace(/[^a-zA-Z0-9.-]/g, "_");
      } catch {
        return "store";
      }
    })();

    return new Response(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="shopaudit-${host}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate PDF report." },
      { status: 500 },
    );
  }
}
