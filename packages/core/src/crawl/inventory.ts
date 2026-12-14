import type { AuditInventory, RuleResult } from "@shopaudit/shared";
import type { CrawlOutput } from "./crawler.js";

function reasonableUrl(value: string): string | undefined {
  try {
    const u = new URL(value);
    return (u.protocol === "https:" || u.protocol === "http:") &&
      !u.username &&
      !u.password &&
      u.href.length <= 2048
      ? u.href
      : undefined;
  } catch {
    return;
  }
}

/** A small verified sample, not a complete catalog export. */
export function buildAuditInventory(crawl: CrawlOutput, rules: RuleResult[]): AuditInventory {
  const issuesByUrl = new Map<string, RuleResult[]>();
  for (const rule of rules) {
    if (rule.status !== "fail") continue;
    for (const url of new Set(rule.affectedUrls)) {
      const stack = issuesByUrl.get(url) ?? [];
      stack.push(rule);
      issuesByUrl.set(url, stack);
    }
  }

  const pages = crawl.pages.filter((page) => page.pageType === "product");
  const images = new Map<string, AuditInventory["images"][number]>();
  const sampledSizes = new Map(crawl.imageAssetChecks.map((check) => [check.url, check]));
  for (const page of crawl.pages) {
    for (const asset of page.images) {
      const url = reasonableUrl(asset.resolvedUrl);
      if (!url) continue;
      const previous = images.get(url);
      if (previous) {
        if (previous.pages.length < 8 && !previous.pages.includes(page.finalUrl))
          previous.pages.push(page.finalUrl);
        previous.missingAlt ||= asset.alt === null;
        continue;
      }
      if (images.size >= 80) continue;
      const sample = sampledSizes.get(asset.resolvedUrl);
      const verified = sample?.status != null && sample.status >= 200 && sample.status < 300;
      images.set(url, {
        url,
        pages: [page.finalUrl],
        missingAlt: asset.alt === null,
        width: asset.width,
        height: asset.height,
        loading: asset.loading,
        bytes: verified ? sample.byteLength : null,
        format: verified ? (sample.contentType?.split(";")[0] ?? null) : null,
      });
    }
  }

  return {
    previewPages: crawl.pages.slice(0, 30).map((page) => ({
      url: page.finalUrl,
      title: page.title,
      description: page.metaDescription,
      socialTitle: page.openGraph["og:title"] ?? null,
      socialDescription: page.openGraph["og:description"] ?? null,
      socialImage: reasonableUrl(page.openGraph["og:image"] ?? "") ?? null,
    })),
    products: pages.slice(0, 50).map((page) => ({
      url: page.finalUrl,
      title: page.title,
      imageCount: page.images.length,
      descriptionWords: page.productDescriptionWordCount,
      findings: (issuesByUrl.get(page.finalUrl) ?? []).map(({ id, name, severity }) => ({
        id,
        name,
        severity,
      })),
    })),
    images: [...images.values()],
    brokenLinks: crawl.internalLinkChecks.flatMap((check) => {
      const url = reasonableUrl(check.url);
      if (!url || check.status == null || ![404, 410].includes(check.status)) return [];
      return [{ url, sourceUrl: check.sourcePageUrl, status: check.status }];
    }),
  };
}
