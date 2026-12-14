export interface RobotsPolicy {
  found: boolean;
  rawText: string;
  sitemaps: string[];
  allowsPath: (pathWithQuery: string) => boolean;
}

interface RuleEntry {
  type: "allow" | "disallow";
  pattern: string;
}

/**
 * Parses robots.txt for ShopAuditBot and wildcard (*) user agents.
 * Follows standard longest-match precedence for Allow vs Disallow directives.
 */
export function parseRobotsTxt(rawText: string, found = true): RobotsPolicy {
  const lines = rawText.split(/\r?\n/);
  const sitemaps: string[] = [];
  const agentRules = new Map<string, RuleEntry[]>();
  let currentAgents: string[] = [];
  let seenDirectiveInGroup = false;

  for (const rawLine of lines) {
    const withoutComment = rawLine.split("#")[0]?.trim() ?? "";
    if (!withoutComment) continue;

    const colonIndex = withoutComment.indexOf(":");
    if (colonIndex === -1) continue;

    const field = withoutComment.slice(0, colonIndex).trim().toLowerCase();
    const value = withoutComment.slice(colonIndex + 1).trim();

    if (field === "user-agent") {
      if (seenDirectiveInGroup) {
        currentAgents = [];
        seenDirectiveInGroup = false;
      }
      const agent = value.toLowerCase();
      if (agent) {
        currentAgents.push(agent);
        if (!agentRules.has(agent)) agentRules.set(agent, []);
      }
    } else if (field === "disallow" || field === "allow") {
      seenDirectiveInGroup = true;
      for (const agent of currentAgents) {
        const list = agentRules.get(agent) ?? [];
        if (value !== "") {
          list.push({ type: field, pattern: value });
        }
        agentRules.set(agent, list);
      }
    } else if (field === "sitemap") {
      if (value) sitemaps.push(value);
    }
  }

  const activeRules =
    agentRules.get("shopauditbot") ?? agentRules.get("*") ?? [];

  function allowsPath(pathWithQuery: string): boolean {
    if (!found || activeRules.length === 0) return true;
    let bestMatch: RuleEntry | null = null;
    for (const rule of activeRules) {
      if (matchesRobotsPattern(pathWithQuery, rule.pattern)) {
        if (!bestMatch || rule.pattern.length > bestMatch.pattern.length) {
          bestMatch = rule;
        } else if (
          rule.pattern.length === bestMatch.pattern.length &&
          rule.type === "allow"
        ) {
          bestMatch = rule;
        }
      }
    }
    return bestMatch ? bestMatch.type === "allow" : true;
  }

  return {
    found,
    rawText,
    sitemaps: Array.from(new Set(sitemaps)),
    allowsPath,
  };
}

function matchesRobotsPattern(path: string, pattern: string): boolean {
  if (pattern === "/") return true;
  const endAnchored = pattern.endsWith("$");
  const core = endAnchored ? pattern.slice(0, -1) : pattern;
  const escaped = core
    .replace(/[.+?^${}()|[\]\\]/g, "\\$&")
    .replace(/\*/g, ".*");
  const regex = new RegExp(`^${escaped}${endAnchored ? "$" : ""}`);
  return regex.test(path);
}
