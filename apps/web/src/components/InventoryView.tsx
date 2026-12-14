"use client";

import { useMemo, useState } from "react";
import type { AuditReport } from "@shopaudit/shared";

type Tab = "products" | "images" | "brokenLinks";
const tabs: Record<Tab, string> = {
  products: "Products",
  images: "Images",
  brokenLinks: "Broken links",
};
const unit = new Intl.NumberFormat("en", { maximumFractionDigits: 1 });

function textCell(value: string | number): string {
  const raw = String(value);
  const safe = /^[\s]*[=+\-@]/.test(raw) || /^[\t\r\n]/.test(raw) ? "'" + raw : raw;
  return '"' + safe.replaceAll('"', '""') + '"';
}

function PublicLink({ url, label }: { url: string; label?: string | null }) {
  let safe: URL | undefined;
  try {
    const candidate = new URL(url);
    if (
      ["https:", "http:"].includes(candidate.protocol) &&
      !candidate.username &&
      !candidate.password
    )
      safe = candidate;
  } catch {
    // Imported reports can contain malformed URLs.
  }
  return safe ? (
    <a
      href={safe.href}
      target="_blank"
      rel="noopener noreferrer"
      className="break-all underline underline-offset-2"
    >
      {label || url}
    </a>
  ) : (
    <span className="break-all">{label || url}</span>
  );
}

export function InventoryView({ report }: { report: AuditReport }) {
  const inventory = report.inventory;
  const [tab, setTab] = useState<Tab>("products");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("observed");
  const q = query.trim().toLowerCase();

  const products = useMemo(() => {
    const items = (inventory?.products ?? []).filter((p) =>
      [p.title, p.url].some((s) => s?.toLowerCase().includes(q)),
    );
    return sort === "priority"
      ? items.sort((a, b) => b.findings.length - a.findings.length)
      : items;
  }, [inventory, q, sort]);
  const images = useMemo(() => {
    const items = (inventory?.images ?? []).filter((img) =>
      [img.url, ...img.pages].some((s) => s.toLowerCase().includes(q)),
    );
    return sort === "priority" ? items.sort((a, b) => (b.bytes ?? -1) - (a.bytes ?? -1)) : items;
  }, [inventory, q, sort]);
  const links = useMemo(
    () =>
      (inventory?.brokenLinks ?? []).filter((link) =>
        [link.url, link.sourceUrl, String(link.status)].some((s) => s.toLowerCase().includes(q)),
      ),
    [inventory, q],
  );

  function exportLinks() {
    const rows = [
      ["Source URL", "Destination URL", "HTTP status"],
      ...links.map((link) => [link.sourceUrl, link.url, link.status]),
    ];
    const blob = new Blob([rows.map((row) => row.map(textCell).join(",")).join("\r\n")], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "shopaudit-broken-links.csv";
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  if (!inventory) return <p>This report has no inventory. Run a new audit to collect one.</p>;
  const count =
    tab === "products" ? products.length : tab === "images" ? images.length : links.length;

  return (
    <section className="space-y-4" aria-label="Audit inventory">
      <p className="text-sm">
        A bounded sample of observed storefront pages and resources, not an export of your Shopify
        catalog.
      </p>
      <div className="flex flex-wrap gap-2" aria-label="Inventory sections">
        {(Object.keys(tabs) as Tab[]).map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={tab === value}
            className="rounded-md border border-current px-3 py-2 text-sm aria-pressed:font-bold aria-pressed:underline"
            onClick={() => {
              setTab(value);
              setQuery("");
              setSort("observed");
            }}
          >
            {tabs[value]}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-sm">
          Search {tabs[tab].toLowerCase()}
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="min-w-0 rounded-md border border-current bg-transparent px-3 py-2"
          />
        </label>
        {tab !== "brokenLinks" && (
          <label className="grid gap-1 text-sm">
            Sort inventory
            <select
              value={sort}
              onChange={(event) => setSort(event.target.value)}
              className="rounded-md border border-current px-3 py-2"
            >
              <option value="observed">Discovery order</option>
              <option value="priority">
                {tab === "images" ? "Largest measured first" : "Most findings first"}
              </option>
            </select>
          </label>
        )}
        {tab === "brokenLinks" && (
          <button
            type="button"
            onClick={exportLinks}
            disabled={!links.length}
            className="rounded-md border border-current px-3 py-2 text-sm disabled:opacity-50"
          >
            Export matching links
          </button>
        )}
      </div>
      <p className="text-sm" aria-live="polite">
        {count} {tabs[tab].toLowerCase()} shown
      </p>
      {count === 0 ? (
        <p className="text-sm">
          {query ? "No matching results." : "None were found in this sample."}
        </p>
      ) : (
        <ul className="divide-y rounded-lg border" aria-label={tabs[tab]}>
          {tab === "products" &&
            products.map((p) => (
              <li key={p.url} className="p-4 text-sm">
                <PublicLink url={p.url} label={p.title} />
                <p>
                  {p.imageCount} images · {p.descriptionWords ?? "Unknown"} description words
                </p>
                {p.findings.length > 0 && (
                  <ul className="mt-2 list-disc pl-5">
                    {p.findings.slice(0, 5).map((rule) => (
                      <li key={rule.id}>
                        {rule.name} ({rule.severity})
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          {tab === "images" &&
            images.map((img) => (
              <li key={img.url} className="p-4 text-sm">
                <PublicLink
                  url={img.url}
                  label={img.url.split(/[?#]/u, 1)[0]?.split("/").at(-1) || "Image asset"}
                />
                <p>
                  {img.width && img.height
                    ? `${img.width} × ${img.height} declared`
                    : "Dimensions not declared"}{" "}
                  ·{" "}
                  {img.bytes === null ? "Size unavailable" : `${unit.format(img.bytes / 1024)} KiB`}{" "}
                  · {img.format ?? "Format unavailable"}
                </p>
                <p>
                  {img.missingAlt
                    ? "Missing alt attribute on a sampled page"
                    : "Alt attribute present in sample"}{" "}
                  · {img.loading ?? "No loading hint"} · {img.pages.length} sampled page(s)
                </p>
              </li>
            ))}
          {tab === "brokenLinks" &&
            links.map((link) => (
              <li key={`${link.sourceUrl} ${link.url}`} className="p-4 text-sm">
                <p>
                  HTTP {link.status} · <PublicLink url={link.url} />
                </p>
                <p>
                  Source: <PublicLink url={link.sourceUrl} />
                </p>
                <p>Update the source link or point it at a replacement page.</p>
              </li>
            ))}
        </ul>
      )}
    </section>
  );
}
