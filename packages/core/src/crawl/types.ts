import type {
  CoreWebVitalsData,
  CrawlSummary,
  PageType,
  ShopifyDetection,
} from "@shopaudit/shared";
import type { RobotsPolicy } from "./robots.js";
import type { SitemapResult } from "./sitemap.js";

export interface HeadingInfo {
  level: number;
  text: string;
}

export interface ImageInfo {
  src: string;
  resolvedUrl: string;
  alt: string | null;
  loading: string | null;
  width: string | null;
  height: string | null;
  srcset: string | null;
  inAnchor: boolean;
  isFirstScreenCandidate: boolean;
  highPriority?: boolean;
  productMedia?: boolean;
  sizes?: string | null;
  linkHasName?: boolean;
}

export interface LinkInfo {
  href: string;
  resolvedUrl: string;
  text: string;
  isInternal: boolean;
  rel: string | null;
}

export interface ScriptInfo {
  src: string | null;
  resolvedUrl: string | null;
  inHead: boolean;
  async: boolean;
  defer: boolean;
  type: string | null;
  isThirdParty: boolean;
  origin: string | null;
}

export interface StylesheetInfo {
  href: string;
  resolvedUrl: string;
  media: string | null;
  inHead: boolean;
}

export interface FormControlInfo {
  tag: string;
  type: string;
  id: string | null;
  name: string | null;
  hasLabelFor: boolean;
  wrappedInLabel: boolean;
  ariaLabel: string | null;
  ariaLabelledBy: string | null;
  placeholder: string | null;
  title: string | null;
}

/** Counts are collected during parsing; rule evaluation never executes storefront code. */
export interface HtmlSignals {
  elementCount: number;
  titleCount: number;
  descriptionCount: number;
  canonicalTargets: string[];
  invalidJsonLd: number;
  jsonLdCount: number;
  duplicateIds: number;
  ariaReferences: number;
  brokenAriaReferences: number;
  ariaStates: number;
  invalidAriaStates: number;
  anchors: number;
  unnamedLinks: number;
  buttons: number;
  unnamedButtons: number;
  frames: number;
  untitledFrames: number;
  tables: number;
  tablesWithoutHeaders: number;
  fontPreloads: number;
  badFontPreloads: number;
  brokenFragments: number;
  fragments: number;
  mainDigest?: string;
  mainHeading?: string;
  collectionDescription: boolean;
  breadcrumbs: boolean;
  search: boolean;
  cart: boolean;
  contact: boolean;
  variantControls: number;
  missingVariantIds: number;
}

export interface ParsedPage {
  signals?: HtmlSignals;
  url: string;
  finalUrl: string;
  pageType: PageType;
  statusCode: number;
  headers: Record<string, string>;
  loadTimeMs: number;
  htmlBytes: number;
  html: string;
  lang: string | null;
  viewport: string | null;
  title: string | null;
  metaDescription: string | null;
  canonical: string | null;
  robotsMeta: string | null;
  openGraph: Record<string, string>;
  twitterCard: Record<string, string>;
  favicons: string[];
  hreflangAlternates: Array<{ locale: string; href: string }>;
  headings: HeadingInfo[];
  hasMainLandmark: boolean;
  hasNavLandmark: boolean;
  hasFooterLandmark: boolean;
  images: ImageInfo[];
  links: LinkInfo[];
  scripts: ScriptInfo[];
  stylesheets: StylesheetInfo[];
  formControls: FormControlInfo[];
  jsonLdObjects: Array<Record<string, unknown>>;
  mainWordCount: number;
  productDescriptionWordCount: number | null;
  productDescriptionText: string | null;
}

export interface InternalLinkCheck {
  url: string;
  /** Final URL of the observed HTTP response, when available. */
  finalUrl?: string;
  sourcePageUrl: string;
  status: number | null;
  error?: string;
}

export interface ImageAssetCheck {
  url: string;
  pageUrl: string;
  contentType: string | null;
  byteLength: number | null;
  status: number | null;
  error?: string;
}

export interface AxeViolationSummary {
  id: string;
  impact: string | null;
  description: string;
  help: string;
  helpUrl: string;
  nodesCount: number;
  sampleTargets: string[];
}

export interface AxeIncompleteSummary {
  id: string;
  description: string;
  help: string;
  helpUrl: string;
  nodesCount: number;
}

export interface PlaywrightPageMetrics {
  url: string;
  resourceTotals?: import("@shopaudit/shared").BrowserResourceTotals;
  ttfbMs: number | null;
  fcpMs: number | null;
  lcpMs: number | null;
  cls: number | null;
  hasSkipLink: boolean;
  positiveTabindexCount: number;
  interactiveWithoutNameCount: number;
  axeViolations: AxeViolationSummary[];
  axeIncomplete: AxeIncompleteSummary[];
}

export interface PlaywrightRunResult {
  used: boolean;
  skippedReason?: string;
  metrics: PlaywrightPageMetrics[];
}

export interface AuditContext {
  targetUrl: string;
  finalUrl: string;
  origin: string;
  shopify: ShopifyDetection;
  robots: RobotsPolicy;
  sitemap: SitemapResult;
  pages: ParsedPage[];
  internalLinkChecks: InternalLinkCheck[];
  imageAssetChecks: ImageAssetCheck[];
  playwright: PlaywrightRunResult;
  coreWebVitals: CoreWebVitalsData;
  crawlSummary: CrawlSummary;
}
