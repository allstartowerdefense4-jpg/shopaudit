import PDFDocument from "pdfkit";
import type { AuditReport, RuleResult, RuleSeverity } from "@shopaudit/shared";

const SEVERITY_ORDER: Record<RuleSeverity, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
};

/**
 * Generates a formatted multi-section PDF report buffer using PDFKit.
 */
export async function exportReportToPdf(report: AuditReport): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: 48,
      info: {
        Title: `ShopAudit Report - ${report.finalUrl}`,
        Author: "ShopAudit (Open Source)",
        Subject: "Shopify Storefront Audit Report",
      },
    });

    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", (err) => reject(err));

    const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;

    // Header banner
    doc
      .font("Helvetica-Bold")
      .fontSize(22)
      .fillColor("#0f172a")
      .text("ShopAudit Storefront Report", { width: pageWidth });

    doc
      .moveDown(0.3)
      .font("Helvetica")
      .fontSize(10)
      .fillColor("#475569")
      .text(`Storefront: ${report.finalUrl}`)
      .text(`Audited at: ${new Date(report.createdAt).toUTCString()}`)
      .text(
        `Shopify Detected: ${report.shopify.isShopify ? "Yes" : "No"} (${report.shopify.confidence} confidence)${report.shopify.themeName ? ` | Theme: ${report.shopify.themeName}` : ""}`,
      )
      .text(
        `Pages Crawled: ${report.crawl.pagesCrawled} | Rule Coverage: ${report.score.coveragePercent}% | Duration: ${(report.crawl.durationMs / 1000).toFixed(1)}s`,
      );

    doc.moveDown(1);

    // Overall Score Box
    const overallText = report.score.overall !== null ? `${report.score.overall}/100` : "N/A";
    doc
      .font("Helvetica-Bold")
      .fontSize(14)
      .fillColor("#0f172a")
      .text(`Overall Score: ${overallText}`);

    doc
      .moveDown(0.25)
      .font("Helvetica")
      .fontSize(9.5)
      .fillColor("#334155")
      .text(report.score.formulaDescription, { width: pageWidth });

    doc.moveDown(0.8);

    // Category Breakdown
    doc.font("Helvetica-Bold").fontSize(12).fillColor("#0f172a").text("Category Scores");
    doc.moveDown(0.3);

    for (const cat of Object.values(report.score.categories)) {
      const scoreLabel = cat.score !== null ? `${cat.score}/100` : "Not measured";
      doc
        .font("Helvetica-Bold")
        .fontSize(10)
        .fillColor("#1e293b")
        .text(`${cat.label}: ${scoreLabel}`, { continued: true })
        .font("Helvetica")
        .fillColor("#475569")
        .text(
          `   (Passed: ${cat.passedRules}, Failed: ${cat.failedRules}, Unknown: ${cat.unknownRules}, Weight: ${Math.round(cat.weight * 100)}%)`,
        );
    }

    doc.moveDown(0.8);

    // Core Web Vitals
    doc.font("Helvetica-Bold").fontSize(12).fillColor("#0f172a").text("Core Web Vitals & Timing");
    doc.moveDown(0.25);
    const cwv = report.coreWebVitals;
    doc
      .font("Helvetica")
      .fontSize(9.5)
      .fillColor("#334155")
      .text(
        `Source: ${cwv.source} | LCP: ${cwv.lcpMs !== undefined ? `${cwv.lcpMs} ms` : "N/A"} | CLS: ${cwv.cls !== undefined ? cwv.cls : "N/A"} | FCP: ${cwv.fcpMs !== undefined ? `${cwv.fcpMs} ms` : "N/A"} | TTFB: ${cwv.ttfbMs !== undefined ? `${cwv.ttfbMs} ms` : "N/A"}`,
      );
    if (cwv.note) {
      doc.fontSize(8.5).fillColor("#64748b").text(cwv.note, { width: pageWidth });
    }

    doc.moveDown(1);

    // Prioritized Failed Findings
    const failedRules = report.rules
      .filter((r) => r.status === "fail")
      .sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);

    doc
      .font("Helvetica-Bold")
      .fontSize(13)
      .fillColor("#0f172a")
      .text(`Prioritized Issues (${failedRules.length})`);
    doc.moveDown(0.4);

    if (failedRules.length === 0) {
      doc
        .font("Helvetica")
        .fontSize(10)
        .fillColor("#15803d")
        .text("No failing rules detected among evaluated checks.");
    } else {
      for (const rule of failedRules) {
        writeRuleBlock(doc, rule, pageWidth);
      }
    }

    // Unknown / Unmeasured Rules
    const unknownRules = report.rules.filter((r) => r.status === "unknown");
    if (unknownRules.length > 0) {
      doc.moveDown(0.6);
      doc
        .font("Helvetica-Bold")
        .fontSize(12)
        .fillColor("#0f172a")
        .text(`Unmeasured / Unknown Checks (${unknownRules.length})`);
      doc.moveDown(0.3);
      for (const rule of unknownRules) {
        ensureSpace(doc, 40);
        doc
          .font("Helvetica-Bold")
          .fontSize(9.5)
          .fillColor("#334155")
          .text(`• ${rule.name} [${rule.category}]`);
        doc
          .font("Helvetica")
          .fontSize(8.5)
          .fillColor("#64748b")
          .text(`  Reason: ${rule.unknownReason ?? rule.summary}`, { width: pageWidth });
      }
    }

    // Manual Checks & Limitations
    doc.moveDown(0.8);
    ensureSpace(doc, 70);
    doc
      .font("Helvetica-Bold")
      .fontSize(12)
      .fillColor("#0f172a")
      .text("Manual Review & Audit Limitations");
    doc.moveDown(0.3);

    for (const mc of report.manualChecks.slice(0, 6)) {
      ensureSpace(doc, 36);
      doc
        .font("Helvetica-Bold")
        .fontSize(9)
        .fillColor("#1e293b")
        .text(`• ${mc.title}${mc.wcagRef ? ` (${mc.wcagRef})` : ""}`);
      doc
        .font("Helvetica")
        .fontSize(8.5)
        .fillColor("#475569")
        .text(`  ${mc.howToVerify}`, { width: pageWidth });
    }

    if (report.limitations.length > 0) {
      doc.moveDown(0.5);
      doc.font("Helvetica-Bold").fontSize(10).fillColor("#0f172a").text("Scope & Limitations");
      for (const lim of report.limitations) {
        ensureSpace(doc, 24);
        doc.font("Helvetica").fontSize(8.5).fillColor("#475569").text(`- ${lim}`, { width: pageWidth });
      }
    }

    doc.end();
  });
}

function writeRuleBlock(doc: PDFKit.PDFDocument, rule: RuleResult, width: number): void {
  ensureSpace(doc, 95);
  doc
    .font("Helvetica-Bold")
    .fontSize(10.5)
    .fillColor("#0f172a")
    .text(`[${rule.severity.toUpperCase()}] ${rule.name}`, { width });

  doc
    .font("Helvetica")
    .fontSize(8.5)
    .fillColor("#64748b")
    .text(
      `Category: ${rule.category} | Difficulty: ${rule.difficulty} | Rule ID: ${rule.id}`,
      { width },
    );

  doc
    .moveDown(0.15)
    .font("Helvetica")
    .fontSize(9.5)
    .fillColor("#1e293b")
    .text(rule.summary, { width });

  doc
    .font("Helvetica")
    .fontSize(9)
    .fillColor("#334155")
    .text(`Why it matters: ${rule.whyItMatters}`, { width });

  doc
    .font("Helvetica")
    .fontSize(9)
    .fillColor("#0f172a")
    .text(`Fix: ${rule.recommendation}`, { width });

  const steps = rule.shopifyFixSteps && rule.shopifyFixSteps.length > 0
    ? rule.shopifyFixSteps
    : rule.fixSteps;
  for (const step of steps.slice(0, 3)) {
    doc.font("Helvetica").fontSize(8.5).fillColor("#475569").text(`  • ${step}`, { width });
  }

  if (rule.evidence.length > 0) {
    doc.font("Helvetica-Bold").fontSize(8.5).fillColor("#334155").text("Affected URLs / Evidence:");
    for (const ev of rule.evidence.slice(0, 4)) {
      doc
        .font("Helvetica")
        .fontSize(8)
        .fillColor("#475569")
        .text(`  - ${ev.url}: ${ev.detail}`, { width });
    }
    if (rule.evidence.length > 4) {
      doc
        .font("Helvetica")
        .fontSize(8)
        .fillColor("#64748b")
        .text(`  ...and ${rule.evidence.length - 4} more item(s).`);
    }
  }

  doc.moveDown(0.6);
}

function ensureSpace(doc: PDFKit.PDFDocument, neededHeight: number): void {
  const bottom = doc.page.height - doc.page.margins.bottom;
  if (doc.y + neededHeight > bottom) {
    doc.addPage();
  }
}
