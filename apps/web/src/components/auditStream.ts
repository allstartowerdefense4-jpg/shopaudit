import type { AuditProgressEvent, AuditReport } from "@shopaudit/shared";
import { AuditReportSchema } from "../lib/history";

export async function readAuditResponse(
  response: Response,
  signal: AbortSignal,
  onProgress: (event: AuditProgressEvent) => void,
): Promise<AuditReport> {
  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null);
    throw new Error(
      body && typeof body === "object" && "error" in body && typeof body.error === "string"
        ? body.error
        : `Request failed (${response.status}).`,
    );
  }
  if (!response.body) throw new Error("The audit server returned an empty response.");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let result: AuditReport | undefined;
  function consume(line: string) {
    if (!line.trim()) return;
    let message;
    try {
      message = JSON.parse(line);
    } catch {
      throw new Error("The audit stream was interrupted.");
    }
    if (message?.type === "error")
      throw new Error(typeof message.error === "string" ? message.error : "Audit failed.");
    if (
      message?.type === "progress" &&
      typeof message.event?.message === "string" &&
      typeof message.event?.stage === "string"
    ) {
      onProgress(message.event);
    } else if (message?.type === "result") {
      const parsed = AuditReportSchema.safeParse(message.report);
      if (!parsed.success)
        throw new Error("The report was incomplete or incompatible. Check your server version.");
      result = parsed.data;
    }
  }
  const cancel = () => {
    void reader.cancel().catch(() => {});
  };
  signal.addEventListener("abort", cancel, { once: true });
  try {
    while (true) {
      signal.throwIfAborted();
      const { done, value } = await reader.read();
      signal.throwIfAborted();
      buffer += decoder.decode(value, { stream: !done });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) consume(line);
      if (done) {
        consume(buffer);
        break;
      }
    }
    if (!result) throw new Error("Audit stopped before a report arrived.");
    return result;
  } finally {
    signal.removeEventListener("abort", cancel);
    cancel();
    reader.releaseLock();
  }
}
