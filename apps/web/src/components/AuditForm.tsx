"use client";
import { useEffect, useState } from "react";
import { ArrowRight, Loader2, ScanSearch, SlidersHorizontal, X } from "lucide-react";
import type { AuditCategory, AuditProgressEvent } from "@shopaudit/shared";
import { z } from "zod";

const preferenceKey = "shopaudit.options.v1";
const groups = ["seo", "shopify", "performance", "accessibility"] as const;
const preferences = z
  .object({
    mode: z.enum(["quick", "standard"]),
    maxPages: z.number().int().min(1).max(25),
    useBrowser: z.boolean(),
    categories: z.array(z.enum(groups)).min(1).max(4),
  })
  .refine((p) => p.mode !== "quick" || p.maxPages <= 5);
const defaults: z.infer<typeof preferences> = {
  mode: "quick",
  maxPages: 5,
  useBrowser: true,
  categories: [...groups],
};
export type AuditRequest = z.infer<typeof preferences> & { url: string; pageSpeedApiKey?: string };

export function AuditForm({
  onRun,
  loading,
  onCancel,
  events,
  error,
  cancelled,
}: {
  onRun: (config: AuditRequest) => void;
  loading: boolean;
  onCancel: () => void;
  events: AuditProgressEvent[];
  error: string;
  cancelled: boolean;
}) {
  const [options, setOptions] = useState(defaults);
  const [show, setShow] = useState(false);
  const [key, setKey] = useState("");
  const [url, setUrl] = useState("");
  const [warning, setWarning] = useState("");
  const { mode, maxPages, categories, useBrowser } = options;
  useEffect(() => {
    try {
      const stored = preferences.safeParse(
        JSON.parse(localStorage.getItem(preferenceKey) ?? "null"),
      );
      if (stored.success) setOptions(stored.data);
    } catch {
      /* Private storage may be unavailable. */
    }
  }, []);
  function update(next: typeof options) {
    setOptions(next);
    try {
      localStorage.setItem(preferenceKey, JSON.stringify(next));
      setWarning("");
    } catch {
      setWarning("Preferences apply to this session only.");
    }
  }
  function toggle(category: AuditCategory) {
    const next = categories.includes(category)
      ? categories.filter((c) => c !== category)
      : [...categories, category];
    if (next.length) update({ ...options, categories: next });
  }
  return (
    <form
      className="min-w-0"
      onSubmit={(e) => {
        e.preventDefault();
        if (loading) return;
        onRun({ ...options, url: url.trim(), pageSpeedApiKey: key.trim() || undefined });
      }}
    >
      <label className="mb-2 block text-sm font-semibold" htmlFor="store-url">
        Public Shopify store URL
      </label>
      <div className="panel flex flex-col gap-2 p-2 shadow-sm sm:flex-row lg:max-[1080px]:flex-col">
        <div className="relative flex min-w-0 flex-1 items-center">
          <ScanSearch size={18} aria-hidden className="pointer-events-none absolute left-3 muted" />
          <input
            id="store-url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            disabled={loading}
            type="text"
            inputMode="url"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            maxLength={500}
            required
            pattern=".*\S.*"
            placeholder="https://yourstore.com"
            className="min-h-12 w-full rounded-xl bg-transparent pr-2 pl-10 text-base placeholder:text-[var(--text-muted)]"
          />
        </div>
        <button type="submit" disabled={loading} className="primary min-h-12 whitespace-nowrap">
          {loading ? (
            <>
              <Loader2 aria-hidden className="animate-spin" size={17} />
              Auditing…
            </>
          ) : (
            <>
              Run audit
              <ArrowRight size={17} aria-hidden />
            </>
          )}
        </button>
      </div>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-1">
        <button
          type="button"
          className="quiet px-1 text-xs"
          aria-expanded={show}
          aria-controls="options"
          onClick={() => setShow(!show)}
        >
          <SlidersHorizontal size={15} aria-hidden />
          Audit options
        </button>
        <span className="text-xs muted">
          {mode === "quick" ? "Quick" : "Standard"} · Up to {maxPages}{" "}
          {maxPages === 1 ? "page" : "pages"} · {categories.length}{" "}
          {categories.length === 1 ? "category" : "categories"}
        </span>
      </div>
      <fieldset
        hidden={!show}
        id="options"
        disabled={loading}
        className="panel mt-2 space-y-4 p-4 text-sm"
      >
        <legend className="sr-only">Audit options</legend>
        <div className="grid grid-cols-2 gap-3">
          <label className="grid gap-1">
            Crawl mode
            <select
              className="field"
              value={mode}
              onChange={(e) =>
                update({
                  ...options,
                  mode: e.target.value === "quick" ? "quick" : "standard",
                  maxPages: e.target.value === "quick" ? 5 : 25,
                })
              }
            >
              <option value="quick">Quick (5)</option>
              <option value="standard">Standard (25)</option>
            </select>
          </label>
          <label className="grid gap-1">
            Page limit
            <select
              className="field"
              value={maxPages}
              onChange={(e) => update({ ...options, maxPages: Number(e.target.value) })}
            >
              {Array.from({ length: mode === "quick" ? 5 : 25 }, (_, i) => (
                <option key={i + 1}>{i + 1}</option>
              ))}
            </select>
          </label>
        </div>
        <fieldset>
          <legend className="mb-2 font-semibold">Report categories</legend>
          <div className="grid grid-cols-2 gap-2">
            {groups.map((group) => (
              <label key={group} className="inline-flex items-center gap-2 capitalize">
                <input
                  type="checkbox"
                  className="size-4"
                  disabled={categories.length === 1 && categories.includes(group)}
                  checked={categories.includes(group)}
                  onChange={() => toggle(group)}
                />
                {group === "seo" ? "SEO" : group}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="flex items-center gap-2">
          <input
            className="size-4"
            type="checkbox"
            checked={useBrowser}
            onChange={(e) => update({ ...options, useBrowser: e.target.checked })}
          />
          Run Chromium and axe checks
        </label>
        <label className="grid gap-1">
          PageSpeed API key (optional)
          <input
            type="password"
            autoComplete="off"
            value={key}
            maxLength={200}
            className="field"
            onChange={(e) => setKey(e.target.value)}
          />
          <span className="text-xs muted">
            Sent to this server for Google PageSpeed Insights. Not saved in preferences or history.
          </span>
        </label>
        <div className="flex flex-wrap items-center justify-between gap-1 text-xs muted">
          {warning || "Options remembered in this browser."}
          <button
            className="quiet text-xs"
            type="button"
            onClick={() => {
              update(defaults);
              setKey("");
            }}
          >
            Reset options
          </button>
        </div>
      </fieldset>
      {loading && (
        <div className="panel mt-3 p-4 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong>Live audit activity</strong>
            <button type="button" onClick={onCancel} className="btn text-xs">
              <X size={14} aria-hidden />
              Cancel audit
            </button>
          </div>
          <p role="status" className="mt-2 font-medium accent">
            {events.at(-1)?.message ?? "Waiting for the audit server…"}
          </p>
          <ol className="mt-2 space-y-1 text-xs muted">
            {events
              .slice(0, -1)
              .reverse()
              .map((event, i) => (
                <li key={i}>
                  <span className="font-mono">{event.stage}</span> · {event.message}
                </li>
              ))}
          </ol>
        </div>
      )}
      {(error || cancelled) && !loading && (
        <div className="panel mt-3 p-4 text-sm">
          <p
            role={error ? "alert" : "status"}
            className={error ? "font-semibold text-rose-700 dark:text-rose-300" : ""}
          >
            {error || "Audit cancelled. No partial report was saved."}
          </p>
          {error && (
            <p className="mt-1 muted">
              Check the public URL. For a slow store, try Quick mode with browser checks off.
            </p>
          )}
          <button type="submit" className="btn mt-3">
            Retry audit
          </button>
        </div>
      )}
    </form>
  );
}
