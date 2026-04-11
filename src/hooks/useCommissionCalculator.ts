import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface CommissionRule {
  id: string;
  market_id: string | null;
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
}

/**
 * Resolves which commission rule to use:
 * 1. Market-specific rule (if exists)
 * 2. Global rule (market_id IS NULL)
 * 3. Fallback to platform_fees defaults
 */
function resolveRule(rules: CommissionRule[], marketId?: string): CommissionRule | null {
  if (marketId) {
    const marketRule = rules.find(r => r.market_id === marketId);
    if (marketRule) return marketRule;
  }
  const globalRule = rules.find(r => !r.market_id);
  return globalRule || null;
}

/**
 * Calculate commission amount from base value using rule_type and ranges
 */
function calculateFromRule(ruleType: string, ranges: any, baseValue: number, fallbackPercent: number): number {
  if (ruleType === "global_percentage") {
    const pct = Array.isArray(ranges) && ranges.length > 0 ? Number(ranges[0]?.percentage || fallbackPercent) : fallbackPercent;
    return Math.round(baseValue * pct / 100);
  }

  if (ruleType === "fixed_range" && Array.isArray(ranges) && ranges.length > 0) {
    // Try exact match first, then find the closest range (last range where baseValue >= min)
    const match = ranges.find((r: any) => baseValue >= Number(r.min) && baseValue <= Number(r.max));
    if (match) return Number(match.fixed_amount || 0);
    // Fallback: use highest range if value exceeds all ranges
    const sorted = [...ranges].sort((a: any, b: any) => Number(a.min) - Number(b.min));
    const last = sorted[sorted.length - 1];
    if (baseValue > Number(last.max)) return Number(last.fixed_amount || 0);
    return 0;
  }

  if (ruleType === "percentage_range" && Array.isArray(ranges) && ranges.length > 0) {
    const match = ranges.find((r: any) => baseValue >= Number(r.min) && baseValue <= Number(r.max));
    if (match) return Math.round(baseValue * Number(match.percentage || 0) / 100);
    // Fallback: use highest range if value exceeds all ranges
    const sorted = [...ranges].sort((a: any, b: any) => Number(a.min) - Number(b.min));
    const last = sorted[sorted.length - 1];
    if (baseValue > Number(last.max)) return Math.round(baseValue * Number(last.percentage || 0) / 100);
    return 0;
  }

  // Fallback
  return Math.round(baseValue * fallbackPercent / 100);
}

/**
 * Full commission calculation engine
 */
export function computeCommission(
  fees: PlatformFeesData,
  rules: CommissionRule[],
  orderAmount: number,
  marketId?: string,
  perItemPrices?: number[] // for embedded mode
): CommissionResult {
  const rule = resolveRule(rules, marketId);
  const mode = rule?.commission_mode || fees.commission_mode || "buyer";
  const method = rule?.rule_type || "global_percentage";
  const ranges = rule?.ranges || [];
  const agentPct = fees.agent_commission_percent;
  const fallbackPct = fees.client_fee_percent + fees.seller_fee_percent;
  const buyerSharePct = fees.commission_buyer_share;
  const sellerSharePct = fees.commission_seller_share;

  let baseValue = orderAmount;
  let totalCommission = 0;

  if (mode === "embedded" && perItemPrices && perItemPrices.length > 0) {
    // Calculate per-item then sum
    totalCommission = perItemPrices.reduce((sum, price) => {
      return sum + calculateFromRule(method, ranges, price, fallbackPct);
    }, 0);
    baseValue = orderAmount;
  } else {
    baseValue = orderAmount;
    totalCommission = calculateFromRule(method, ranges, baseValue, fallbackPct);
  }

  const agentCommission = totalCommission > 0 ? Math.round(totalCommission * agentPct / 100) : 0;
  const platformFee = totalCommission - agentCommission;

  let buyerPays = orderAmount;
  let sellerReceives = orderAmount;

  if (mode === "buyer") {
    buyerPays = orderAmount + totalCommission;
    sellerReceives = orderAmount;
  } else if (mode === "seller") {
    buyerPays = orderAmount;
    sellerReceives = orderAmount - totalCommission;
  } else if (mode === "shared") {
    const buyerPortion = Math.round(totalCommission * buyerSharePct / 100);
    const sellerPortion = totalCommission - buyerPortion;
    buyerPays = orderAmount + buyerPortion;
    sellerReceives = orderAmount - sellerPortion;
  } else if (mode === "embedded") {
    buyerPays = orderAmount + totalCommission;
    sellerReceives = orderAmount; // seller keeps original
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
  };
}

export function useCommissionCalculator() {
  const [fees, setFees] = useState<PlatformFeesData | null>(null);
  const [rules, setRules] = useState<CommissionRule[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetch = async () => {
      const [{ data: feesData }, { data: rulesData }] = await Promise.all([
        supabase.from("platform_fees").select("*").limit(1).single(),
        supabase.from("commission_rules").select("*"),
      ]);
      if (feesData) {
        setFees({
          commission_mode: feesData.commission_mode || "buyer",
          client_fee_percent: Number(feesData.client_fee_percent),
          seller_fee_percent: Number(feesData.seller_fee_percent),
          agent_commission_percent: Number(feesData.agent_commission_percent),
          commission_buyer_share: Number(feesData.commission_buyer_share),
          commission_seller_share: Number(feesData.commission_seller_share),
        });
      }
      setRules((rulesData as CommissionRule[]) || []);
      setLoading(false);
    };
    fetch();
  }, []);

  const calculateCommission = (orderAmount: number, marketId?: string, perItemPrices?: number[]): CommissionResult => {
    if (!fees) {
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
      };
    }
    return computeCommission(fees, rules, orderAmount, marketId, perItemPrices);
  };

  const applyCommission = (orderAmount: number, marketId?: string): number => {
    const result = calculateCommission(orderAmount, marketId);
    return result.buyerPays;
  };

  return { calculateCommission, applyCommission, loading, platformFees: fees, rules };
}

export const commissionModeLabels: Record<string, string> = {
  buyer: "Buyer Pays Commission",
  seller: "Seller Pays Commission",
  shared: "Shared Commission",
  embedded: "Embedded in Product Price",
};
