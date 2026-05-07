/**
 * Village Shopping pricing engine.
 * Computes transport + commission given a vendor's pricing config and an order context.
 * Pure functions — easy to test, easy to snapshot into village_orders.pricing_snapshot.
 */

export type TransportMode = "negotiable" | "fixed" | "distance_range" | "percentage" | "free_above" | "self_pickup_only";
export type DeliveryChoice = "delivery" | "self_pickup";
export type CommissionMode = "global_percentage" | "fixed" | "tiered";
export type CommissionPayer = "buyer" | "vendor" | "shared" | "embedded";

/** Distance range rule: 0–10km = 1000, 10–20km = 2000 ... */
export interface DistanceRangeRule {
  min_km: number;        // inclusive
  max_km: number | null; // exclusive; null = unlimited
  amount: number;        // RWF
}

/** Percentage rule: percent of subtotal, optionally tiered by subtotal range */
export interface PercentageRule {
  min_amount: number;        // inclusive
  max_amount: number | null; // exclusive; null = unlimited
  percent: number;           // 0–100
}

/** Commission tier rule: percent OR fixed per subtotal range */
export interface CommissionTierRule {
  min_amount: number;
  max_amount: number | null;
  percent?: number;  // if set, percent of subtotal in this tier
  fixed?: number;    // otherwise fixed RWF
}

export interface VendorPricingConfig {
  // Transport
  transport_mode: TransportMode;
  transport_fixed_amount: number;
  transport_free_above: number | null;
  transport_rules: DistanceRangeRule[] | PercentageRule[];
  // Commission
  commission_mode: CommissionMode;
  commission_payer: CommissionPayer;
  commission_percent: number; // used for global_percentage
  commission_fixed_amount: number;
  commission_rules: CommissionTierRule[];
  /** When commission_payer = "shared": % paid by buyer (0-100). Vendor pays the remainder. */
  commission_buyer_share?: number;
  commission_vendor_share?: number;
}

export interface PricingContext {
  subtotal: number;
  distance_km?: number | null;
  /** Buyer's choice — defaults to "delivery". When "self_pickup", transport is forced to 0. */
  delivery_choice?: DeliveryChoice;
}

export interface PricingResult {
  transport: number;
  commission: number;
  commission_payer: CommissionPayer;
  /** Amount the buyer pays on top of subtotal (transport + commission if buyer pays). */
  buyer_addon: number;
  /** Total the buyer must pay. */
  grand_total: number;
  /** Net the vendor keeps (subtotal − commission if vendor pays). */
  vendor_net: number;
  notes: string[];
}

/* ----------------------- Transport ----------------------- */

export function computeTransport(cfg: VendorPricingConfig, ctx: PricingContext): { amount: number; notes: string[] } {
  const notes: string[] = [];
  let amount = 0;

  // Buyer chose self-pickup → always free, regardless of vendor mode
  if (ctx.delivery_choice === "self_pickup") {
    notes.push("Self-pickup — no transport charged");
    return { amount: 0, notes };
  }

  // Free-above-threshold short-circuit (any mode except negotiable / pickup-only)
  if (
    cfg.transport_mode !== "negotiable" &&
    cfg.transport_mode !== "self_pickup_only" &&
    cfg.transport_free_above != null &&
    ctx.subtotal >= cfg.transport_free_above
  ) {
    notes.push(`Free delivery (subtotal ≥ ${cfg.transport_free_above})`);
    return { amount: 0, notes };
  }

  switch (cfg.transport_mode) {
    case "negotiable":
      notes.push("Transport is negotiable — agreed with vendor");
      amount = 0;
      break;
    case "self_pickup_only":
      notes.push("Vendor offers self-pickup only");
      amount = 0;
      break;
    case "free_above":
      // Below threshold pay fixed amount; above threshold = free (handled above)
      amount = Math.max(0, Number(cfg.transport_fixed_amount) || 0);
      if (cfg.transport_free_above != null) {
        notes.push(`Free above ${cfg.transport_free_above} RWF`);
      }
      break;
    case "fixed":
      amount = Math.max(0, Number(cfg.transport_fixed_amount) || 0);
      break;
    case "distance_range": {
      const km = Number(ctx.distance_km ?? 0);
      const rules = (cfg.transport_rules || []) as DistanceRangeRule[];
      const match = rules.find((r) => km >= r.min_km && (r.max_km == null || km < r.max_km));
      if (match) amount = Math.max(0, Math.round(match.amount));
      else notes.push("No distance rule matched — defaulting to 0");
      break;
    }
    case "percentage": {
      const rules = (cfg.transport_rules || []) as PercentageRule[];
      const match = rules.find((r) => ctx.subtotal >= r.min_amount && (r.max_amount == null || ctx.subtotal < r.max_amount));
      if (match) amount = Math.round((ctx.subtotal * (Number(match.percent) || 0)) / 100);
      else notes.push("No percentage rule matched — defaulting to 0");
      break;
    }
  }
  return { amount, notes };
}

/* ----------------------- Commission ----------------------- */

export function computeCommission(cfg: VendorPricingConfig, ctx: PricingContext): { amount: number; notes: string[] } {
  const notes: string[] = [];
  let amount = 0;

  switch (cfg.commission_mode) {
    case "global_percentage":
      amount = Math.round((ctx.subtotal * (Number(cfg.commission_percent) || 0)) / 100);
      break;
    case "fixed":
      amount = Math.max(0, Number(cfg.commission_fixed_amount) || 0);
      break;
    case "tiered": {
      const rules = (cfg.commission_rules || []) as CommissionTierRule[];
      const match = rules.find((r) => ctx.subtotal >= r.min_amount && (r.max_amount == null || ctx.subtotal < r.max_amount));
      if (match) {
        if (match.percent != null) amount = Math.round((ctx.subtotal * (Number(match.percent) || 0)) / 100);
        else amount = Math.max(0, Math.round(Number(match.fixed) || 0));
      } else {
        notes.push("No commission tier matched — defaulting to 0");
      }
      break;
    }
  }
  return { amount, notes };
}

/* ----------------------- Total ----------------------- */

export function computePricing(cfg: VendorPricingConfig, ctx: PricingContext): PricingResult {
  const t = computeTransport(cfg, ctx);
  const c = computeCommission(cfg, ctx);
  let buyerCommission = 0;
  let vendorCommission = 0;
  let commissionAmt = c.amount;

  if (cfg.commission_payer === "embedded") {
    // The cart subtotal is the buyer-facing price (commission already inside it).
    // Back-compute the commission that's embedded so admin can show the split.
    if (cfg.commission_mode === "global_percentage") {
      const p = Number(cfg.commission_percent) || 0;
      // subtotal = base * (1 + p/100)  →  embedded = subtotal * p / (100 + p)
      commissionAmt = Math.round((ctx.subtotal * p) / (100 + p));
    }
    vendorCommission = commissionAmt;
  } else if (cfg.commission_payer === "buyer") {
    buyerCommission = commissionAmt;
  } else if (cfg.commission_payer === "vendor") {
    vendorCommission = commissionAmt;
  } else {
    // shared
    const bShare = Math.min(100, Math.max(0, Number(cfg.commission_buyer_share ?? 50)));
    buyerCommission = Math.round((commissionAmt * bShare) / 100);
    vendorCommission = commissionAmt - buyerCommission;
  }

  const buyer_addon = t.amount + buyerCommission;
  const grand_total = ctx.subtotal + buyer_addon;
  const vendor_net = ctx.subtotal - vendorCommission;
  return {
    transport: t.amount,
    commission: commissionAmt,
    commission_payer: cfg.commission_payer,
    buyer_addon,
    grand_total,
    vendor_net,
    notes: [...t.notes, ...c.notes],
  };
}

/** Build a config object from a raw vendor row (handles legacy fields). */
export function vendorPricingFromRow(v: any): VendorPricingConfig {
  return {
    transport_mode: (v?.transport_mode as TransportMode) || "negotiable",
    transport_fixed_amount: Number(v?.transport_fixed_amount) || 0,
    transport_free_above: v?.transport_free_above ?? null,
    transport_rules: Array.isArray(v?.transport_rules) ? v.transport_rules : [],
    commission_mode: (v?.commission_mode as CommissionMode) || "global_percentage",
    commission_payer: (v?.commission_payer as CommissionPayer) || "buyer",
    commission_percent: Number(v?.commission_percent) || 0,
    commission_fixed_amount: Number(v?.commission_fixed_amount) || 0,
    commission_rules: Array.isArray(v?.commission_rules) ? v.commission_rules : [],
    commission_buyer_share: v?.commission_buyer_share != null ? Number(v.commission_buyer_share) : 50,
    commission_vendor_share: v?.commission_vendor_share != null ? Number(v.commission_vendor_share) : 50,
  };
}

/** Human-readable label for a transport mode. */
export const TRANSPORT_MODE_LABELS: Record<TransportMode, string> = {
  negotiable: "Negotiable (agreed with vendor)",
  fixed: "Fixed amount",
  distance_range: "Fixed amount by distance range",
  percentage: "Percentage by order value range",
  free_above: "Free delivery above threshold (else fixed)",
  self_pickup_only: "Self-pickup only (no delivery)",
};

export const COMMISSION_MODE_LABELS: Record<CommissionMode, string> = {
  global_percentage: "Global percentage",
  fixed: "Fixed amount",
  tiered: "Tiered by order value",
};

export const COMMISSION_PAYER_LABELS: Record<CommissionPayer, string> = {
  buyer: "Buyer pays (added at checkout)",
  vendor: "Vendor pays (deducted from earnings)",
  shared: "Shared (split buyer / vendor)",
  embedded: "Embedded in product price (buyer sees final price)",
};

/**
 * For embedded commission, return the buyer-visible unit price
 * (base price + per-unit commission markup). Applies to all commission modes:
 *  - global_percentage: marks up by the percent
 *  - fixed: adds the fixed amount per unit
 *  - tiered: finds the tier matching the unit price and applies its percent / fixed
 */
export function embeddedDisplayPrice(cfg: VendorPricingConfig, basePrice: number): number {
  if (cfg.commission_payer !== "embedded") return basePrice;
  const markup = embeddedUnitMarkup(cfg, basePrice);
  return Math.round(basePrice + markup);
}

/** Per-unit commission markup (in RWF) added to the base price under embedded mode. */
export function embeddedUnitMarkup(cfg: VendorPricingConfig, basePrice: number): number {
  if (cfg.commission_payer !== "embedded") return 0;
  switch (cfg.commission_mode) {
    case "global_percentage": {
      const pct = Number(cfg.commission_percent) || 0;
      return Math.round((basePrice * pct) / 100);
    }
    case "fixed":
      return Math.max(0, Number(cfg.commission_fixed_amount) || 0);
    case "tiered": {
      const rules = (cfg.commission_rules || []) as CommissionTierRule[];
      const match = rules.find((r) => basePrice >= r.min_amount && (r.max_amount == null || basePrice < r.max_amount));
      if (!match) return 0;
      if (match.percent != null) return Math.round((basePrice * (Number(match.percent) || 0)) / 100);
      return Math.max(0, Math.round(Number(match.fixed) || 0));
    }
  }
  return 0;
}
