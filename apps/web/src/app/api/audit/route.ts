import { isIP } from "node:net";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { runStoreAudit } from "@shopaudit/core";
import { normalizeTargetUrl, type AuditOptions } from "@shopaudit/shared";
import { checkRateLimit } from "@/lib/rateLimit";
import { acceptsJson, readBoundedJson, RequestBodyTooLarge } from "@/lib/requestJson";

export const runtime = "nodejs";
export const maxDuration = 60;

const category = z.enum(["seo", "shopify", "performance", "accessibility"]);
const AuditRequestSchema = z
  .object({
    url: z.string().trim().min(1, "Store URL is required").max(500, "URL is too long"),
    maxPages: z.number().int().min(1).max(25).optional(),
    mode: z.enum(["quick", "standard"]).optional(),
    categories: z.array(category).min(1).max(4).optional(),
    useBrowser: z.boolean().optional(),
    pageSpeedApiKey: z.string().max(200).optional(),
  })
  .strict()
  .superRefine((input, context) => {
    if (input.mode === "quick" && (input.maxPages ?? 0) > 5) {
      context.addIssue({
        code: "custom",
        path: ["maxPages"],
        message: "Quick audits check up to 5 pages.",
      });
    }
  });

const maxBodyBytes = 4096;

function clientKey(req: NextRequest): string {
  const address = process.env.SHOPAUDIT_TRUST_PROXY === "1" ? req.headers.get("x-real-ip") : null;
  return address && isIP(address) ? address : "local";
}

function errorMessage(reason: unknown): string {
  return reason instanceof Error ? reason.message : "Audit failed while fetching the storefront.";
}

export async function POST(req: NextRequest) {
  if (!acceptsJson(req)) {
    return NextResponse.json({ error: "Use an application/json request body." }, { status: 415 });
  }
  const limit = checkRateLimit(`audit:${clientKey(req)}`, 6, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Rate limit exceeded. Try again in ${limit.retryAfterSeconds}s.` },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  let input: z.infer<typeof AuditRequestSchema>;
  try {
    input = AuditRequestSchema.parse(await readBoundedJson(req, maxBodyBytes));
    normalizeTargetUrl(input.url);
  } catch (err) {
    const error =
      err instanceof z.ZodError
        ? err.issues.map((i) => i.message).join("; ")
        : err instanceof SyntaxError
          ? "Invalid JSON request body."
          : errorMessage(err);
    return NextResponse.json({ error }, { status: err instanceof RequestBodyTooLarge ? 413 : 400 });
  }

  const work = new AbortController();
  const signal = AbortSignal.any([req.signal, work.signal]);
  const options: AuditOptions = {
    signal,
    mode: input.mode,
    maxPages: input.maxPages ?? (input.mode ? undefined : 10),
    useBrowser: input.useBrowser ?? true,
    categories: input.categories,
    pageSpeedApiKey: input.pageSpeedApiKey || undefined,
  };
  const wantsStream =
    req.nextUrl.searchParams.get("stream") === "1" ||
    req.headers.get("accept")?.includes("application/x-ndjson");

  if (!wantsStream) {
    try {
      return NextResponse.json({ report: await runStoreAudit(input.url, options) });
    } catch (err) {
      return NextResponse.json(
        { error: signal.aborted ? "Audit canceled." : errorMessage(err) },
        {
          status: signal.aborted ? 499 : 422,
        },
      );
    }
  }

  const encoder = new TextEncoder();
  let consumerClosed = false;
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      function sendLine(payload: Record<string, unknown>) {
        if (!consumerClosed) controller.enqueue(encoder.encode(`${JSON.stringify(payload)}\n`));
      }
      async function run() {
        try {
          const report = await runStoreAudit(input.url, {
            ...options,
            onProgress: (event) => sendLine({ type: "progress", event }),
          });
          sendLine({ type: "result", report });
        } catch (err) {
          sendLine({
            type: "error",
            error: signal.aborted ? "Audit canceled." : errorMessage(err),
          });
        } finally {
          if (!consumerClosed) {
            consumerClosed = true;
            controller.close();
          }
        }
      }
      void run();
    },
    cancel(reason) {
      consumerClosed = true;
      work.abort(reason);
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}
