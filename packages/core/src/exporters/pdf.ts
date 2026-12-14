import PDFDocument from "pdfkit";
import type { AuditReport } from "@shopaudit/shared";
import { reportSections, webLink, type Line } from "./model.js";

const margin = 48;
const ink = "#193143";
const accent = "#056859";

function ensureSpace(doc: PDFKit.PDFDocument, needed: number): void {
  const available = doc.page.height - 2 * margin;
  if (doc.y + Math.min(needed, available) > doc.page.height - margin && doc.y > margin) {
    doc.addPage();
  }
}

function writeLine(doc: PDFKit.PDFDocument, line: Line): void {
  const body = (line.check ? "[  ]  " : "") + line.text;
  const href = line.url && webLink(line.url);
  doc.font(line.heading ? "Helvetica-Bold" : "Helvetica").fontSize(line.heading ? 12 : 10);
  // Let PDFKit wrap paragraphs that cross a page, but don't orphan headings
  // or leave a short evidence snippet separated from its URL.
  const height = doc.heightOfString(body, { lineGap: 2 });
  ensureSpace(doc, (line.heading ? height + 34 : Math.min(height, 60)) + (line.url ? 14 : 0));
  if (line.heading) doc.moveDown(0.5);
  doc.fillColor(ink).text(body, { lineGap: 2 });
  if (line.url) {
    doc
      .font("Helvetica")
      .fontSize(9)
      .fillColor(href ? accent : ink)
      .text(href || line.url, href ? { link: href, underline: true } : {});
  }
  doc.moveDown(0.35);
}

/** Portable offline report. Only explicit HTTP(S) references become PDF actions. */
export async function exportReportToPdf(report: AuditReport): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin,
      info: {
        Title: `ShopAudit Report - ${report.finalUrl}`,
        Author: "ShopAudit",
        Subject: "Storefront audit",
      },
    });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    let page = 1;
    doc.on("pageAdded", () => {
      // Drawing without text leaves PDFKit's active paragraph styles intact
      // when a long finding flows onto another page.
      doc
        .save()
        .rect(margin, 26, doc.page.width - 2 * margin, 2)
        .fill(accent)
        .restore();
      page++;
    });
    doc.rect(0, 0, doc.page.width, 122).fill(ink);
    doc.font("Helvetica-Bold").fontSize(28).fillColor("white").text("ShopAudit");
    doc.font("Helvetica").fontSize(13).fillColor("#cdeae3").text("Storefront audit report");
    doc.y = 150;
    const sections = reportSections(report);
    for (const section of sections) {
      // The first page contains the executive summary and category scores.
      if (section.title === "Crawl summary" && page === 1) doc.addPage();
      ensureSpace(doc, 85);
      doc.font("Helvetica-Bold").fontSize(16).fillColor(accent).text(section.title).moveDown(0.4);
      for (const line of section.lines) writeLine(doc, line);
      doc.moveDown(0.7);
    }
    doc.end();
  });
}
