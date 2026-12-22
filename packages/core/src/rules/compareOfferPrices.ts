import { hasType, objects } from "./structuredData.js";

type Entity = Record<string, unknown>;
type Comparison = "inverted" | "consistent" | "unknown" | "absent";

const priceType = (v: unknown) =>
  typeof v === "string" ? v.replace(/^https?:\/\/schema\.org\//, "") : "";

function amount(node: Entity) {
  const price = node.price;
  const currency = node.priceCurrency;
  if (
    (typeof price !== "number" && (typeof price !== "string" || !/^\d+(?:\.\d+)?$/.test(price))) ||
    typeof currency !== "string" ||
    !/^[A-Z]{3}$/.test(currency)
  )
    return undefined;
  const value = Number(price);
  if (!Number.isFinite(value) || value < 0 || value > Number.MAX_SAFE_INTEGER) return undefined;
  return { value, currency };
}

// Compare only an explicit, same-offer pair in the sampled markup. Do not
// borrow prices or currencies from neighboring variants, member tiers or ranges.
export function compareOfferPrices(offer: Entity): Comparison {
  const raw = offer.priceSpecification;
  const specs = objects(raw);
  const reference = specs.filter((s) =>
    ["StrikethroughPrice", "ListPrice"].includes(priceType(s.priceType)),
  );
  if (!reference.length) return "absent";
  if (
    !hasType(offer, "Offer") ||
    "lowPrice" in offer ||
    "highPrice" in offer ||
    "validForMemberTier" in offer ||
    reference.length !== 1 ||
    (Array.isArray(raw) && raw.length !== specs.length)
  )
    return "unknown";

  const activeSpecs = specs.filter(
    (s) => s.priceType === undefined && s.validForMemberTier === undefined,
  );
  const active = "price" in offer ? offer : activeSpecs.length === 1 ? activeSpecs[0] : undefined;
  const regular = reference[0];
  if (!active || activeSpecs.length > 1) return "unknown";
  // A unit/quantity, tier or dated specification may not describe the same sale.
  const qualifiers = [
    "validForMemberTier",
    "referenceQuantity",
    "eligibleQuantity",
    "eligibleRegion",
    "ineligibleRegion",
    "unitCode",
    "unitText",
    "validFrom",
    "validThrough",
    "priceValidUntil",
    "billingDuration",
    "billingIncrement",
    "billingStart",
    "minPrice",
    "maxPrice",
  ];
  if (
    qualifiers.some((key) => key in offer || key in active || key in regular) ||
    !hasType(regular, "UnitPriceSpecification") ||
    (active !== offer && !hasType(active, "UnitPriceSpecification")) ||
    specs.some((s) => !hasType(s, "UnitPriceSpecification"))
  )
    return "unknown";
  const a = amount(active);
  const b = amount(regular);
  if (!a || !b || a.currency !== b.currency) return "unknown";
  // Conflicting duplicate active markup does not establish a reliable pair.
  if (active === offer && activeSpecs.length) {
    const other = amount(activeSpecs[0]);
    if (!other || other.value !== a.value || other.currency !== a.currency) return "unknown";
  }
  return b.value < a.value ? "inverted" : "consistent";
}
