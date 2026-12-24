export type AuditCategory = "seo" | "performance" | "shopify" | "accessibility";

export type RuleSeverity = "critical" | "high" | "medium" | "low";

export type RuleStatus = "pass" | "fail" | "unknown" | "not_applicable";

export type FixDifficulty = "easy" | "moderate" | "hard";

export interface EvidenceItem {
  url: string;
  element?: string;
  selector?: string;
  detail: string;
  value?: string | number;
}

export interface RuleMetadata {
  id: string;
  assessment?: "confirmed" | "recommendation" | "heuristic";
  name: string;
  category: AuditCategory;
  description: string;
  severity: RuleSeverity;
  difficulty: FixDifficulty;
  whyItMatters: string;
  recommendation: string;
  fixSteps: string[];
  shopifyFixSteps?: string[];
  docsUrl: string;
  manualReviewNote?: string;
}

export interface RuleResult extends RuleMetadata {
  status: RuleStatus;
  passRatio?: number;
  summary: string;
  evidence: EvidenceItem[];
  affectedUrls: string[];
  checkedCount: number;
  passedCount: number;
  failedCount: number;
  unknownReason?: string;
  manualReviewRequired?: boolean;
}

export interface ManualCheckItem {
  id: string;
  category: AuditCategory;
  title: string;
  reason: string;
  howToVerify: string;
  wcagRef?: string;
}

export interface CategoryScore {
  category: AuditCategory;
  label: string;
  score: number | null;
  weight: number;
  evaluatedRules: number;
  passedRules: number;
  failedRules: number;
  unknownRules: number;
  notApplicableRules?: number;
  maxPossibleWeight: number;
  earnedWeight: number;
}

export interface ScoreBreakdown {
  overall: number | null;
  methodologyVersion: string;
  formulaDescription: string;
  categories: Record<AuditCategory, CategoryScore>;
  coveragePercent: number;
  countsBySeverity: Record<RuleSeverity, number>;
  countsByStatus: Record<Exclude<RuleStatus, "not_applicable">, number> & {
    not_applicable?: number;
  };
}

export interface ShopifyDetection {
  isShopify: boolean;
  confidence: "high" | "medium" | "low" | "none";
  signals: string[];
  themeName?: string;
  shopDomain?: string;
  myshopifyDomain?: string;
  currency?: string;
}

export type PageType = "home" | "product" | "collection" | "policy" | "page" | "other";

export interface PageSummary {
  url: string;
  finalUrl: string;
  pageType: PageType;
  statusCode: number;
  title?: string;
  loadTimeMs: number;
  htmlBytes: number;
  imageCount: number;
  thirdPartyScripts: number;
}

export type ResourceKind = "document" | "script" | "style" | "image" | "font" | "other";

export interface BrowserResourceTotals {
  pageUrl: string;
  observedRequests: number;
  measuredRequests: number;
  measuredTransferBytes: number | null;
  thirdPartyMeasuredBytes: number | null;
  byType: Record<ResourceKind, number>;
}

export interface CoreWebVitalsData {
  source: "pagespeed_insights" | "playwright_timing" | "unavailable";
  lcpMs?: number;
  cls?: number;
  inpMs?: number;
  fcpMs?: number;
  ttfbMs?: number;
  speedIndexMs?: number;
  performanceScore?: number;
  field?: {
    scope: "page" | "origin";
    lcpMs?: number;
    cls?: number;
    inpMs?: number;
  };
  note?: string;
}

export interface CrawlSummary {
  startUrl: string;
  normalizedOrigin: string;
  startedAt: string;
  completedAt: string;
  durationMs: number;
  pagesCrawled: number;
  pageLimit: number;
  robotsTxtFound: boolean;
  robotsTxtAllowsCrawl: boolean;
  sitemapFound: boolean;
  sitemapUrlsCount: number;
  playwrightUsed: boolean;
  playwrightSkippedReason?: string;
  blockedOrSkippedUrls: Array<{ url: string; reason: string }>;
}

export interface AuditInventory {
  previewPages?: Array<{
    url: string;
    title: string | null;
    description: string | null;
    socialTitle: string | null;
    socialDescription: string | null;
    socialImage: string | null;
  }>;
  products: Array<{
    url: string;
    title: string | null;
    imageCount: number;
    descriptionWords: number | null;
    findings: Array<{ id: string; name: string; severity: RuleSeverity }>;
  }>;
  images: Array<{
    url: string;
    pages: string[];
    width: string | null;
    height: string | null;
    loading: string | null;
    missingAlt: boolean;
    bytes: number | null;
    format: string | null;
  }>;
  brokenLinks: Array<{ url: string; sourceUrl: string; status: number }>;
}

export interface AuditReport {
  version: string;
  id: string;
  targetUrl: string;
  finalUrl: string;
  createdAt: string;
  shopify: ShopifyDetection;
  crawl: CrawlSummary;
  score: ScoreBreakdown;
  rules: RuleResult[];
  manualChecks: ManualCheckItem[];
  pages: PageSummary[];
  coreWebVitals: CoreWebVitalsData;
  resourceTotals?: BrowserResourceTotals[];
  inventory?: AuditInventory;
  limitations: string[];
}

/** Page inventory context only; none of these statuses verifies a rule-level repair. */
export interface PageRecheck {
  ruleId: string;
  url: string | null;
  sample: "listed" | "redirected" | "not_listed" | "unknown";
}

export interface AuditComparison {
  baselineId: string;
  currentId: string;
  targetUrl: string;
  baselineDate: string;
  currentDate: string;
  overallDelta: number | null;
  categoryDeltas: Record<AuditCategory, number | null>;
  /** Aggregate transitions only, never a count of verified page repairs. */
  newlyPassed: RuleResult[];
  pageRechecks?: PageRecheck[];
  newlyFailed: RuleResult[];
  unchangedFailed: RuleResult[];
  persistentUnknown: RuleResult[];
  warnings?: string[];
  coverageDelta?: number;
}

export type AuditMode = "quick" | "standard" | "deep";

export interface AuditOptions {
  signal?: AbortSignal;
  mode?: AuditMode;
  authorized?: boolean;
  categories?: AuditCategory[];
  maxPages?: number;
  maxConcurrency?: number;
  requestTimeoutMs?: number;
  userAgent?: string;
  useBrowser?: boolean;
  pageSpeedApiKey?: string;
  /** @deprecated Public storefront audits always honor robots.txt. */
  respectRobotsTxt?: boolean;
  onProgress?: (event: AuditProgressEvent) => void;
}

export interface AuditProgressEvent {
  stage:
    | "validating"
    | "sitemap"
    | "crawling"
    | "assets"
    | "browser"
    | "evaluating"
    | "reporting"
    | "complete";
  message: string;
  completed?: number;
  total?: number;
}
