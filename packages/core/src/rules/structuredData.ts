import type { ParsedPage } from "../crawl/types.js";
type Entity = Record<string, unknown>;

export function objects(value: unknown): Entity[] {
  return (Array.isArray(value) ? value : [value]).filter(
    (item): item is Entity => item !== null && typeof item === "object" && !Array.isArray(item),
  );
}

export function hasType(node: Entity, ...types: string[]) {
  const type = node["@type"];
  return (Array.isArray(type) ? type : [type]).some(
    (name) =>
      typeof name === "string" && types.includes(name.replace(/^https?:\/\/schema\.org\//i, "")),
  );
}

// Traverse named relationships only, not arbitrary nested reviews or recommended
// items. Inline @id references can be cyclic; dereference them just one hop.
export function schema(page: ParsedPage) {
  const nodes = [...page.jsonLdObjects];
  for (const node of nodes) {
    for (const field of ["@graph", "mainEntity", "breadcrumb", "hasVariant", "publisher"]) {
      for (const child of objects(node[field])) nodes.push(child);
    }
  }
  const ids = new Map<string, Entity>();
  for (const node of nodes) {
    if (typeof node["@id"] === "string" && node["@type"]) ids.set(node["@id"], node);
  }
  const resolve = (value: unknown) =>
    objects(value).map((node) =>
      typeof node["@id"] === "string" && !node["@type"] ? (ids.get(node["@id"]) ?? node) : node,
    );
  const products = nodes.filter((node) => hasType(node, "Product"));
  const groups = nodes.filter((node) => hasType(node, "ProductGroup"));
  const offers = [...products, ...groups].flatMap((product) => resolve(product.offers));
  return { nodes, products, groups, offers };
}
