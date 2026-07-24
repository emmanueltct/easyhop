import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface CommissionRule {
  id: string;
  market_id: string | null;
  seller_id: string | null;
  commission_mode: string | null;
  rule_type: string;
  ranges: any;
}


export interface PlatformFeesData {
  commission_mode: string;
  client_fee_percent: number;
  seller_fee_percent: number;
  agent_commission_percent: number;
  commission_buyer_share: number;
  commission_seller_share: number;
}

export interface PerItemData {
  unitPrice: number;
  quantity: number;
  productId?: string;
  variationId?: string;
  productName?: string;
  unit?: string;
  unitQuantity?: number;
  sellerId?: string | null;
  marketId?: string | null;
  priceIncludesCommission?: boolean;
}


export interface CommissionItemBreakdown {
  product_id?: string;
  variation_id?: string;
  product_name?: string;
  unit?: string;
  unit_quantity?: number;
  seller_id?: string | null;
  quantity: number;
  seller_price: number;
  seller_line_total: number;
  buyer_price: number;
  buyer_line_total: number;
  commission: number;
  commission_total: number;
  buyer_commission: number;
  buyer_commission_total: number;
  seller_commission: number;
  seller_commission_total: number;
}

export interface CommissionResult {
  commissionMode: string;
  calculationMethod: string;
  baseValue: number;
  totalCommission: number;
  agentCommission: number;
  platformFee: number;
  buyerPays: number;
  sellerReceives: number;
  agentPercentage: number;
  buyerShare: number;
  sellerShare: number;
  items: CommissionItemBreakdown[];
  appliedRules?: AppliedRuleSummary[];
}

export interface AppliedRuleSummary {
  sellerId: string | null;
  marketId: string | null;
  scope: RuleScope;
  ruleId: string | null;
  method: string;
  mode: string;
  commissionTotal: number;
}

export type RuleScope = "seller-in-market" | "market" | "global" | "default";

export interface ResolvedRule {
  rule: CommissionRule | null;
  scope: RuleScope;
}

export const scopeLabels: Record<RuleScope, string> = {
  "seller-in-market": "Seller in Market",
  market: "Market",
  global: "Global",
  default: "System Default",
};

export function resolveRuleWithScope(
  rules: CommissionRule[],
  marketId?: string | null,
  sellerId?: string | null,
  cache?: Map<string, ResolvedRule>,
): ResolvedRule {
  const key = `${marketId || ""}|${sellerId || ""}`;
  if (cache?.has(key)) return cache.get(key)!;

  let result: ResolvedRule = { rule: null, scope: "default" };
  if (marketId && sellerId) {
    const r = rules.find((x) => x.market_id === marketId && x.seller_id === sellerId);
    if (r) result = { rule: r, scope: "seller-in-market" };
  }
  if (!result.rule && marketId) {
    const r = rules.find((x) => x.market_id === marketId && !x.seller_id);
    if (r) result = { rule: r, scope: "market" };
  }
  if (!result.rule) {
    const r = rules.find((x) => !x.market_id && !x.seller_id) || null;
    if (r) result = { rule: r, scope: "global" };
  }
  cache?.set(key, result);
  return result;
}

function resolveRule(
  rules: CommissionRule[],
  marketId?: string | null,
  sellerId?: string | null,
  cache?: Map<string, ResolvedRule>,
): CommissionRule | null {
  return resolveRuleWithScope(rules, marketId, sellerId, cache).rule;
}


function calculateFromRule(ruleType: string, ranges: any, baseValue: number, fallbackPercent: number): number {
  if (ruleType === "global_percentage") {
    const pct = Array.isArray(ranges) && ranges.length > 0 ? Number(ranges[0]?.percentage || fallbackPercent) : fallbackPercent;
    return Math.round(baseValue * pct / 100);
  }

  if (ruleType === "fixed_range" && Array.isArray(ranges) && ranges.length > 0) {
    const match = ranges.find((range: any) => baseValue >= Number(range.min) && baseValue <= Number(range.max));
    if (match) return Number(match.fixed_amount || 0);

    const sorted = [...ranges].sort((a: any, b: any) => Number(a.min) - Number(b.min));
    const last = sorted[sorted.length - 1];
    if (last && baseValue > Number(last.max)) return Number(last.fixed_amount || 0);

    return 0;
  }

  if (ruleType === "percentage_range" && Array.isArray(ranges) && ranges.length > 0) {
    const match = ranges.find((range: any) => baseValue >= Number(range.min) && baseValue <= Number(range.max));
    if (match) return Math.round(baseValue * Number(match.percentage || 0) / 100);

    const sorted = [...ranges].sort((a: any, b: any) => Number(a.min) - Number(b.min));
    const last = sorted[sorted.length - 1];
    if (last && baseValue > Number(last.max)) return Math.round(baseValue * Number(last.percentage || 0) / 100);

    return 0;
  }

  return Math.round(baseValue * fallbackPercent / 100);
}

function allocateIntegers(total: number, weights: number[]) {
  if (total <= 0 || weights.length === 0) return weights.map(() => 0);

  const positiveWeights = weights.map((weight) => Math.max(weight, 0));
  const weightTotal = positiveWeights.reduce((sum, weight) => sum + weight, 0);

  if (weightTotal === 0) {
    const base = Math.floor(total / weights.length);
    const remainder = total - base * weights.length;
    return weights.map((_, index) => base + (index < remainder ? 1 : 0));
  }

  const raw = positiveWeights.map((weight) => (total * weight) / weightTotal);
  const allocated = raw.map((value) => Math.floor(value));
  let remainder = total - allocated.reduce((sum, value) => sum + value, 0);

  raw
    .map((value, index) => ({ index, remainder: value - allocated[index] }))
    .sort((a, b) => b.remainder - a.remainder)
    .forEach(({ index }) => {
      if (remainder <= 0) return;
      allocated[index] += 1;
      remainder -= 1;
    });

  return allocated;
}

function inferEmbeddedUnitAmounts(ruleType: string, ranges: any, buyerUnitPrice: number, fallbackPercent: number) {
  const safeBuyerPrice = Math.max(0, Number(buyerUnitPrice || 0));

  if (ruleType === "global_percentage") {
    const pct = Array.isArray(ranges) && ranges.length > 0 ? Number(ranges[0]?.percentage || fallbackPercent) : fallbackPercent;
    const sellerPrice = pct > 0 ? Math.round((safeBuyerPrice * 100) / (100 + pct)) : safeBuyerPrice;
    return { sellerPrice, commission: Math.max(0, safeBuyerPrice - sellerPrice) };
  }

  if (Array.isArray(ranges) && ranges.length > 0) {
    for (const range of ranges) {
      if (ruleType === "fixed_range") {
        const commission = Math.max(0, Number(range.fixed_amount || 0));
        const sellerPrice = Math.max(0, safeBuyerPrice - commission);
        if (sellerPrice >= Number(range.min || 0) && sellerPrice <= Number(range.max || 0)) {
          return { sellerPrice, commission: Math.max(0, safeBuyerPrice - sellerPrice) };
        }
      }

      if (ruleType === "percentage_range") {
        const pct = Math.max(0, Number(range.percentage || 0));
        const sellerPrice = pct > 0 ? Math.round((safeBuyerPrice * 100) / (100 + pct)) : safeBuyerPrice;
        if (sellerPrice >= Number(range.min || 0) && sellerPrice <= Number(range.max || 0)) {
          return { sellerPrice, commission: Math.max(0, safeBuyerPrice - sellerPrice) };
        }
      }
    }
  }

  const fallbackSellerPrice = fallbackPercent > 0 ? Math.round((safeBuyerPrice * 100) / (100 + fallbackPercent)) : safeBuyerPrice;
  return { sellerPrice: fallbackSellerPrice, commission: Math.max(0, safeBuyerPrice - fallbackSellerPrice) };
}

export function getCalculationMethodLabel(method: string, commissionMode?: string) {
  const productBased = commissionMode === "embedded" || commissionMode === "seller";

  if (method === "global_percentage") return "Global Percentage";
  if (method === "fixed_range") return productBased ? "Fixed Amount by Product Price Range" : "Fixed Amount by Order Range";
  if (method === "percentage_range") return productBased ? "Percentage by Product Price Range" : "Percentage by Order Range";

  return method || "—";
}

export function computeCommission(
  fees: PlatformFeesData,
  rules: CommissionRule[],
  orderAmount: number,
  marketId?: string,
  perItemData?: PerItemData[]
): CommissionResult {
  // Resolve rules with a per-call cache — avoids repeated .find() scans on large carts
  const ruleCache = new Map<string, ResolvedRule>();
  const resolved = resolveRuleWithScope(rules, marketId, null, ruleCache);
  const rule = resolved.rule;
  const mode = rule?.commission_mode || fees.commission_mode || "buyer";
  const method = rule?.rule_type || "global_percentage";
  const ranges = rule?.ranges || [];
  const agentPct = Number(fees.agent_commission_percent || 0);
  const fallbackPct = Number(fees.client_fee_percent || 0) + Number(fees.seller_fee_percent || 0);
  const buyerSharePct = Number(fees.commission_buyer_share || 0);
  const sellerSharePct = Number(fees.commission_seller_share || 0);
  const itemsInput = (perItemData || []).filter((item) => Number(item.quantity || 0) > 0);

  // Per-item rule resolution — enables per-seller / per-market overrides.
  const itemResolutions = itemsInput.map((item) =>
    resolveRuleWithScope(rules, item.marketId ?? marketId, item.sellerId ?? null, ruleCache)
  );
  const itemRules = itemResolutions.map((r) => ({
    method: r.rule?.rule_type || method,
    ranges: r.rule?.ranges || ranges,
  }));

  const embeddedItemBreakdown = itemsInput.map((item, i) => {
    const quantity = Number(item.quantity || 0);
    const m = itemRules[i].method;
    const rg = itemRules[i].ranges;
    if (mode === "embedded" && item.priceIncludesCommission) {
      const buyerPrice = Number(item.unitPrice || 0);
      const inferred = inferEmbeddedUnitAmounts(m, rg, buyerPrice, fallbackPct);
      return {
        sellerPrice: inferred.sellerPrice,
        buyerPrice,
        sellerLineTotal: inferred.sellerPrice * quantity,
        buyerLineTotal: buyerPrice * quantity,
        commissionTotal: inferred.commission * quantity,
      };
    }

    const sellerPrice = Number(item.unitPrice || 0);
    const commissionPerUnit = mode === "embedded"
      ? calculateFromRule(m, rg, sellerPrice, fallbackPct)
      : 0;
    return {
      sellerPrice,
      buyerPrice: sellerPrice + commissionPerUnit,
      sellerLineTotal: sellerPrice * quantity,
      buyerLineTotal: (sellerPrice + commissionPerUnit) * quantity,
      commissionTotal: commissionPerUnit * quantity,
    };
  });

  const sellerSubtotal = itemsInput.length > 0
    ? (mode === "embedded"
      ? embeddedItemBreakdown.reduce((sum, item) => sum + item.sellerLineTotal, 0)
      : itemsInput.reduce((sum, item) => sum + Number(item.unitPrice || 0) * Number(item.quantity || 0), 0))
    : orderAmount;

  let baseValue = sellerSubtotal;
  let totalCommission = 0;
  let itemCommissionTotals: number[] = [];

  if (itemsInput.length > 0) {
    if (mode === "embedded" || mode === "seller") {
      itemCommissionTotals = itemsInput.map((item, i) => {
        const m = itemRules[i].method;
        const rg = itemRules[i].ranges;
        if (mode === "embedded" && item.priceIncludesCommission) {
          return inferEmbeddedUnitAmounts(m, rg, Number(item.unitPrice || 0), fallbackPct).commission * Number(item.quantity || 0);
        }
        const commissionPerUnit = calculateFromRule(m, rg, Number(item.unitPrice || 0), fallbackPct);
        return commissionPerUnit * Number(item.quantity || 0);
      });
      totalCommission = itemCommissionTotals.reduce((sum, value) => sum + value, 0);
    } else {
      totalCommission = calculateFromRule(method, ranges, sellerSubtotal, fallbackPct);
      itemCommissionTotals = allocateIntegers(
        totalCommission,
        itemsInput.map((item) => Number(item.unitPrice || 0) * Number(item.quantity || 0))
      );
    }
  } else {
    baseValue = orderAmount;
    totalCommission = calculateFromRule(method, ranges, baseValue, fallbackPct);
  }


  let buyerCommissionTotals = itemCommissionTotals.map(() => 0);
  let sellerCommissionTotals = itemCommissionTotals.map(() => 0);

  if (mode === "buyer" || mode === "embedded") {
    buyerCommissionTotals = [...itemCommissionTotals];
  } else if (mode === "seller") {
    sellerCommissionTotals = [...itemCommissionTotals];
  } else if (mode === "shared") {
    const totalBuyerCommission = Math.round(totalCommission * buyerSharePct / 100);
    buyerCommissionTotals = allocateIntegers(totalBuyerCommission, itemCommissionTotals);
    sellerCommissionTotals = itemCommissionTotals.map((lineCommission, index) => lineCommission - buyerCommissionTotals[index]);
  }

  const items: CommissionItemBreakdown[] = itemsInput.map((item, index) => {
    const quantity = Number(item.quantity || 0);
    const commissionTotal = itemCommissionTotals[index] || 0;
    const buyerCommissionTotal = buyerCommissionTotals[index] || 0;
    const sellerCommissionTotal = sellerCommissionTotals[index] || 0;
    const embeddedBreakdown = mode === "embedded" ? embeddedItemBreakdown[index] : null;
    const sellerPrice = embeddedBreakdown ? embeddedBreakdown.sellerPrice : Number(item.unitPrice || 0);
    const sellerLineTotal = embeddedBreakdown ? embeddedBreakdown.sellerLineTotal : sellerPrice * quantity;
    const buyerLineTotal = mode === "embedded"
      ? (embeddedBreakdown?.buyerLineTotal || sellerLineTotal)
      : sellerLineTotal + buyerCommissionTotal;
    const buyerPrice = mode === "embedded"
      ? (embeddedBreakdown?.buyerPrice || Number(item.unitPrice || 0))
      : (quantity > 0 ? Math.round(buyerLineTotal / quantity) : buyerLineTotal);

    return {
      product_id: item.productId,
      variation_id: item.variationId,
      product_name: item.productName,
      unit: item.unit,
      unit_quantity: item.unitQuantity,
      seller_id: item.sellerId,
      quantity,
      seller_price: sellerPrice,
      seller_line_total: sellerLineTotal,
      buyer_price: buyerPrice,
      buyer_line_total: buyerLineTotal,
      commission: quantity > 0 ? Math.round(commissionTotal / quantity) : commissionTotal,
      commission_total: commissionTotal,
      buyer_commission: quantity > 0 ? Math.round(buyerCommissionTotal / quantity) : buyerCommissionTotal,
      buyer_commission_total: buyerCommissionTotal,
      seller_commission: quantity > 0 ? Math.round(sellerCommissionTotal / quantity) : sellerCommissionTotal,
      seller_commission_total: sellerCommissionTotal,
    };
  });

  const agentCommission = totalCommission > 0 ? Math.round(totalCommission * agentPct / 100) : 0;
  const platformFee = totalCommission - agentCommission;
  const totalBuyerCommission = buyerCommissionTotals.reduce((sum, value) => sum + value, 0);
  const totalSellerCommission = sellerCommissionTotals.reduce((sum, value) => sum + value, 0);
  const buyerPays = sellerSubtotal + totalBuyerCommission;
  const sellerReceives = sellerSubtotal - totalSellerCommission;

  // Aggregate applied rules by (marketId, sellerId) for the breakdown UI
  const appliedMap = new Map<string, AppliedRuleSummary>();
  itemsInput.forEach((item, idx) => {
    const res = itemResolutions[idx];
    const mId = item.marketId ?? marketId ?? null;
    const sId = item.sellerId ?? null;
    const key = `${mId || ""}|${sId || ""}`;
    const existing = appliedMap.get(key);
    const add = itemCommissionTotals[idx] || 0;
    if (existing) {
      existing.commissionTotal += add;
    } else {
      appliedMap.set(key, {
        sellerId: sId,
        marketId: mId,
        scope: res.scope,
        ruleId: res.rule?.id || null,
        method: res.rule?.rule_type || method,
        mode: res.rule?.commission_mode || mode,
        commissionTotal: add,
      });
    }
  });
  if (appliedMap.size === 0) {
    appliedMap.set("__order__", {
      sellerId: null,
      marketId: marketId || null,
      scope: resolved.scope,
      ruleId: rule?.id || null,
      method,
      mode,
      commissionTotal: totalCommission,
    });
  }

  return {
    commissionMode: mode,
    calculationMethod: method,
    baseValue,
    totalCommission,
    agentCommission,
    platformFee,
    buyerPays,
    sellerReceives,
    agentPercentage: agentPct,
    buyerShare: mode === "shared" ? buyerSharePct : (mode === "buyer" || mode === "embedded" ? 100 : 0),
    sellerShare: mode === "shared" ? sellerSharePct : (mode === "seller" ? 100 : 0),
    items,
    appliedRules: Array.from(appliedMap.values()),
  };
}

// Module-level cache so re-mounted components don't re-fetch commission config on every navigation
let _cachedFees: PlatformFeesData | null = null;
let _cachedRules: CommissionRule[] | null = null;
let _cachedAt = 0;
let _inflight: Promise<{ fees: PlatformFeesData | null; rules: CommissionRule[] }> | null = null;
const CACHE_TTL_MS = 60_000;

export function invalidateCommissionCache() {
  _cachedFees = null;
  _cachedRules = null;
  _cachedAt = 0;
}

async function loadCommissionConfig() {
  const fresh = Date.now() - _cachedAt < CACHE_TTL_MS;
  if (_cachedFees && _cachedRules && fresh) {
    return { fees: _cachedFees, rules: _cachedRules };
  }
  if (_inflight) return _inflight;
  _inflight = (async () => {
    const [{ data: feesData }, { data: rulesData }] = await Promise.all([
      supabase.from("platform_fees").select("*").limit(1).single(),
      supabase.from("commission_rules").select("*"),
    ]);
    const fees: PlatformFeesData | null = feesData
      ? {
          commission_mode: feesData.commission_mode || "buyer",
          client_fee_percent: Number(feesData.client_fee_percent),
          seller_fee_percent: Number(feesData.seller_fee_percent),
          agent_commission_percent: Number(feesData.agent_commission_percent),
          commission_buyer_share: Number(feesData.commission_buyer_share),
          commission_seller_share: Number(feesData.commission_seller_share),
        }
      : null;
    const rules = (rulesData as CommissionRule[]) || [];
    _cachedFees = fees;
    _cachedRules = rules;
    _cachedAt = Date.now();
    _inflight = null;
    return { fees, rules };
  })();
  return _inflight;
}

export function useCommissionCalculator() {
  const [fees, setFees] = useState<PlatformFeesData | null>(_cachedFees);
  const [rules, setRules] = useState<CommissionRule[]>(_cachedRules || []);
  const [loading, setLoading] = useState(!_cachedFees);

  useEffect(() => {
    let mounted = true;
    loadCommissionConfig().then(({ fees, rules }) => {
      if (!mounted) return;
      setFees(fees);
      setRules(rules);
      setLoading(false);
    });
    return () => { mounted = false; };
  }, []);


  const calculateCommission = (orderAmount: number, marketId?: string, perItemData?: PerItemData[]): CommissionResult => {
    if (!fees) {
      const fallbackItems = (perItemData || []).map((item) => ({
        product_id: item.productId,
        variation_id: item.variationId,
        product_name: item.productName,
        unit: item.unit,
        unit_quantity: item.unitQuantity,
        seller_id: item.sellerId,
        quantity: Number(item.quantity || 0),
        seller_price: Number(item.unitPrice || 0),
        seller_line_total: Number(item.unitPrice || 0) * Number(item.quantity || 0),
        buyer_price: Number(item.unitPrice || 0),
        buyer_line_total: Number(item.unitPrice || 0) * Number(item.quantity || 0),
        commission: 0,
        commission_total: 0,
        buyer_commission: 0,
        buyer_commission_total: 0,
        seller_commission: 0,
        seller_commission_total: 0,
      }));

      return {
        commissionMode: "none",
        calculationMethod: "none",
        baseValue: orderAmount,
        totalCommission: 0,
        agentCommission: 0,
        platformFee: 0,
        buyerPays: orderAmount,
        sellerReceives: orderAmount,
        agentPercentage: 0,
        buyerShare: 0,
        sellerShare: 0,
        items: fallbackItems,
      };
    }

    return computeCommission(fees, rules, orderAmount, marketId, perItemData);
  };

  const applyCommission = (amount: number, marketId?: string) => {
    if (!fees) return amount;

    const rule = resolveRule(rules, marketId);
    const mode = rule?.commission_mode || fees.commission_mode || "buyer";
    if (mode !== "embedded") return amount;

    return calculateCommission(amount, marketId, [{ unitPrice: amount, quantity: 1 }]).buyerPays;
  };

  return { calculateCommission, applyCommission, loading, platformFees: fees, rules };
}

export const commissionModeLabels: Record<string, string> = {
  buyer: "Buyer Pays Commission",
  seller: "Seller Pays Commission",
  shared: "Shared Commission",
  embedded: "Embedded in Product Price",
};
