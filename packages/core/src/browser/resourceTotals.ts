import type { BrowserResourceTotals, ResourceKind } from "@shopaudit/shared";

export interface ResourceTimingSample {
  url: string;
  initiator: string;
  transferBytes: number;
  encodedBytes: number;
}

function classify(type: string, path: string): ResourceKind {
  if (type === "navigation") return "document";
  if (type === "script" || /\.m?js$/i.test(path)) return "script";
  if (/\.css$/i.test(path)) return "style";
  if (type === "img" || /\.(?:avif|gif|jpg|jpeg|png|svg|webp|ico)$/i.test(path)) return "image";
  if (/\.(?:woff2?|otf|ttf)$/i.test(path)) return "font";
  return "other";
}

/** Only add transfer measurements the browser exposed; retain observed request coverage. */
export function aggregateResourceTimings(
  pageUrl: string,
  samples: ResourceTimingSample[],
): BrowserResourceTotals {
  const origin = new URL(pageUrl).origin;
  const byType = {
    document: 0,
    script: 0,
    style: 0,
    image: 0,
    font: 0,
    other: 0,
  };
  let observedRequests = 0;
  let measuredRequests = 0;
  let measuredTransferBytes = 0;
  let thirdPartyMeasuredBytes = 0;

  for (const sample of samples) {
    let url: URL;
    try {
      url = new URL(sample.url);
    } catch {
      continue;
    }
    if (!["http:", "https:"].includes(url.protocol)) continue;
    observedRequests += 1;
    const thirdParty = origin !== url.origin;
    const bytesExposed = sample.transferBytes > 0 || sample.encodedBytes > 0;
    if (!bytesExposed || !Number.isFinite(sample.transferBytes) || sample.transferBytes < 0)
      continue;
    measuredRequests += 1;
    measuredTransferBytes += sample.transferBytes;
    if (thirdParty) thirdPartyMeasuredBytes += sample.transferBytes;
    byType[classify(sample.initiator, url.pathname)] += sample.transferBytes;
  }

  return {
    pageUrl,
    observedRequests,
    measuredRequests,
    measuredTransferBytes: measuredRequests ? measuredTransferBytes : null,
    thirdPartyMeasuredBytes: measuredRequests ? thirdPartyMeasuredBytes : null,
    byType,
  };
}
