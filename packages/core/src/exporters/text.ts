import type { AuditReport } from "@shopaudit/shared";
import { reportSections, webLink, type Line } from "./model.js";

function html(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function markdown(text: string): string {
  // Keep untrusted titles, snippets and selectors on one line outside Markdown syntax.
  return text
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[\\`*_[\]{}()#!|~]/g, "\\$&")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function asMarkdown({ text, url, heading, check }: Line): string {
  const prefix = heading ? "\n### " : check ? "- [ ] " : "- ";
  let line = prefix + markdown(text);
  if (url) {
    const link = webLink(url);
    line += link ? ` <${link.replaceAll("&", "&amp;")}>` : " " + markdown(url);
  }
  return line;
}

export function exportReportToMarkdown(report: AuditReport): string {
  const sections = reportSections(report).map(
    ({ title, lines }) => `## ${markdown(title)}\n\n${lines.map(asMarkdown).join("\n")}`,
  );
  return ["# ShopAudit storefront report", ...sections].join("\n\n") + "\n";
}

function asHtml({ text, url, heading, check }: Line): string {
  if (heading) return `<h3>${html(text)}</h3>`;
  let body = (check ? "&#9744; " : "") + html(text);
  if (url) {
    const link = webLink(url);
    body += link
      ? ` <a href="${html(link)}" rel="noopener noreferrer">${html(link)}</a>`
      : " " + html(url);
  }
  return `<p>${body}</p>`;
}

/** Static, offline report. No external requests or inline report scripts. */
export function exportReportToHtml(report: AuditReport): string {
  const sections = reportSections(report).map(
    ({ title, lines }) =>
      `<section><h2>${html(title)}</h2>\n${lines.map(asHtml).join("\n")}</section>`,
  );
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<title>ShopAudit storefront report | ${html(report.finalUrl)}</title>
<style>
*{box-sizing:border-box}
body{margin:auto;padding:2rem 5%;max-width:60rem;background:#f4f7f8;color:#193143;font:1rem/1.55 system-ui,sans-serif;overflow-wrap:anywhere}
h1{font-size:clamp(1.7rem,5vw,2.4rem);line-height:1.15;letter-spacing:-.04em}
h1 span{color:#056859}
section{background:white;padding:clamp(1rem,4vw,2rem);margin:1rem 0;border:1px solid #ccdadd;border-radius:1rem}
section:first-child{border-top:.3rem solid #077767}
h2{font-size:1.35rem;margin:0 0 .8rem}
h3{font-size:1.05rem;border-top:1px solid #ccdadd;padding-top:.8rem;margin:1rem 0 .4rem}
p{margin:.45rem 0}
a{color:#005b8f;text-underline-offset:.18em}
@media print{body{padding:0;background:white;font-size:10pt}section{padding:0;border:none}h2,h3{break-after:avoid}p{orphans:2;widows:2}}
</style></head>
<body><header><h1><span>ShopAudit</span> storefront report</h1></header>
<main>${sections.join("\n")}</main></body></html>\n`;
}
