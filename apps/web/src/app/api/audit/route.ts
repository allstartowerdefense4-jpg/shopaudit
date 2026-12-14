import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { runStoreAudit } from "@shopaudit/core";
import { normalizeTargetUrl } from "@shopaudit/shared";
import { checkRateLimit } from "@/lib/rateLimit";

export const runtime = "nodejs";
export const maxDuration = 60;

const AuditRequestSchema = z.object({
  url: z.string().min(1, "Store URL is required").max(500, "URL is too long"),
  maxPages: z.number().int().min(1).max(20).optional(),
  useBrowser: z.boolean().optional(),
  pageSpeedApiKey: z.string().max(200).optional(),
});

function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return req.headers.get("x-real-ip") ?? "local";
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const limit = checkRateLimit(`audit:${ip}`, 6, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `Rate limit exceeded. Please wait ${limit.retryAfterSeconds}s before running another audit.`,
      },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSeconds) },
      },
    );
  }

  let parsedBody: z.infer<typeof AuditRequestSchema>;
  try {
    const raw = await req.json();
    parsedBody = AuditRequestSchema.parse(raw);
  } catch (err) {
    const msg =
      err instanceof z.ZodError
        ? err.issues.map((i) => i.message).join("; ")
        : "Invalid JSON request body.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }

  try {
    normalizeTargetUrl(parsedBody.url);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid target URL." },
      { status: 400 },
    );
  }

  const wantsStream =
    req.nextUrl.searchParams.get("stream") === "1" ||
    req.headers.get("accept")?.includes("application/x-ndjson");

  if (!wantsStream) {
    try {
      const report = await runStoreAudit(parsedBody.url, {
        maxPages: parsedBody.maxPages ?? 10,
        useBrowser: parsedBody.useBrowser ?? true,
        pageSpeedApiKey: parsedBody.pageSpeedApiKey || undefined,
      });
      return NextResponse.json({ report });
    } catch (err) {
      return NextResponse.json(
        {
          error:
            err instanceof Error
              ? err.message
              : "Audit failed while fetching the storefront.",
        },
        { status: 422 },
      );
    }
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const sendLine = (payload: Record<string, unknown>) => {
        controller.enqueue(encoder.encode(`${JSON.stringify(payload)}\n`));
      };

      try {
        const report = await runStoreAudit(parsedBody.url, {
          maxPages: parsedBody.maxPages ?? 10,
          useBrowser: parsedBody.useBrowser ?? true,
          pageSpeedApiKey: parsedBody.pageSpeedApiKey || undefined,
          onProgress: (event) => {
            sendLine({ type: "progress", event });
          },
        });
        sendLine({ type: "result", report });
      } catch (err) {
        sendLine({
          type: "error",
          error:
            err instanceof Error
              ? err.message
              : "Audit failed while fetching the storefront.",
        });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
