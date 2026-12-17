import { load } from "cheerio";
import { classifyPageType } from "../crawl/parser.js";
import type { AuditContext } from "../crawl/types.js";
import { htmlPages } from "./storefrontMetadata.js";
import type { RuleEvaluation } from "./types.js";

const variantId = /^[1-9][0-9]{0,29}$/;
const secondary =
  "aside, footer, nav, product-recommendations, quick-add, [data-product-recommendations], [data-quick-add], [hidden], template";

export function evaluateRequestedVariant(ctx: AuditContext): RuleEvaluation | undefined {
  if (!ctx.targetUrl) return;
  const request = new URL(ctx.targetUrl);
  const variants = request.searchParams.getAll("variant");
  if (!variants.length || classifyPageType(request.href) !== "product") return;

  const unknown = (reason: string): RuleEvaluation => ({
    status: "unknown",
    summary: "The requested variant could not be verified in the served HTML.",
    unknownReason: reason,
    manualReviewRequired: true,
  });

  if (variants.length !== 1 || !variantId.test(variants[0]))
    return unknown("The landing URL does not name one valid variant ID.");
  const requested = variants[0];
  const page = htmlPages(ctx.pages).find((sample) => sample.finalUrl === ctx.finalUrl);
  if (!page || page.pageType !== "product" || !page.html)
    return unknown("No successful product HTML was available for the landing page.");

  const landed = new URL(page.finalUrl);
  const landedVariants = landed.searchParams.getAll("variant");
  if (
    landed.hostname !== request.hostname ||
    landed.pathname.replace(/\/+$/, "") !== request.pathname.replace(/\/+$/, "") ||
    landedVariants.length !== 1 ||
    landedVariants[0] !== requested
  )
    return unknown("The final URL changed or no longer identifies the same requested variant.");

  const $ = load(page.html);
  const forms = $("form[action]")
    .toArray()
    .filter((form) => {
      if ($(form).closest(secondary).length) return false;
      if ($('main, [role="main"]').length && !$(form).closest('main, [role="main"]').length)
        return false;
      try {
        const action = new URL($(form).attr("action")!, landed);
        return action.origin === landed.origin && /\/cart\/add(?:\.js)?\/?$/i.test(action.pathname);
      } catch {
        return false;
      }
    });
  if (forms.length !== 1)
    return unknown("No single primary add-to-cart form could be identified in the initial HTML.");

  const form = forms[0];
  const formId = $(form).attr("id");
  const controls = $('input[name="id"], select[name="id"], textarea[name="id"], button[name="id"]')
    .toArray()
    .filter((el) => {
      const owner = $(el).attr("form");
      if ($(el).is(":disabled") || $(el).closest("fieldset[disabled], template").length)
        return false;
      return owner !== undefined
        ? !!formId && owner === formId
        : $(el).closest("form").get(0) === form;
    });
  if (controls.length !== 1)
    return unknown("The primary form has no single identifiable variant control.");

  const control = $(controls[0]);
  let selected: string | undefined;
  if (control.is('input[type="hidden" i]')) selected = control.attr("value");
  if (control.is("select:not([multiple])")) {
    const options = control.find("option[selected]");
    if (
      options.length === 1 &&
      !options.is("[disabled]") &&
      !options.closest("optgroup[disabled]").length
    )
      selected = options.attr("value");
  }
  if (!selected || !variantId.test(selected))
    return unknown("The initial HTML does not expose one explicit selected variant ID.");

  const matches = selected === requested;
  return {
    status: matches ? "pass" : "fail",
    checkedCount: 1,
    passedCount: Number(matches),
    failedCount: Number(!matches),
    summary: matches
      ? "The landing URL variant matches the primary form in the initial HTML."
      : "The landing URL variant differs from the primary form in the initial HTML.",
    manualReviewRequired: !matches,
    evidence: [
      {
        url: page.finalUrl,
        detail: `Requested variant ${requested}; initial form variant ${selected}. No form was submitted.`,
      },
    ],
  };
}
