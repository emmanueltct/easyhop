import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { type CommissionRule } from "@/hooks/useCommissionCalculator";

export interface PlatformFees {
  id: string;
  commission_mode: string;
  client_fee_percent: number;
  seller_fee_percent: number;
  agent_commission_percent: number;
  transport_fee_per_km: number;
  delivery_mode: string;
  delivery_base_price: number;
  delivery_base_km: number;
  delivery_extra_per_km: number;
  min_order_amount: number;
  commission_seller_share: number;
  commission_buyer_share: number;
  free_delivery_threshold: number;
}

/**
 * Calculate commission from a base value using rule_type and ranges.
 * Mirrors calculateFromRule in useCommissionCalculator.ts
 */
function calculateFromRule(ruleType: string, ranges: any, baseValue: number, fallbackPercent: number): number {
  if (ruleType === "global_percentage") {
    const pct = Array.isArray(ranges) && ranges.length > 0 ? Number(ranges[0]?.percentage || fallbackPercent) : fallbackPercent;
    return Math.round(baseValue * pct / 100);
  }

  if (ruleType === "fixed_range" && Array.isArray(ranges) && ranges.length > 0) {
    const match = ranges.find((r: any) => baseValue >= Number(r.min) && baseValue <= Number(r.max));
    if (match) return Number(match.fixed_amount || 0);
    const sorted = [...ranges].sort((a: any, b: any) => Number(a.min) - Number(b.min));
    const last = sorted[sorted.length - 1];
    if (baseValue > Number(last.max)) return Number(last.fixed_amount || 0);
    return 0;
  }

  if (ruleType === "percentage_range" && Array.isArray(ranges) && ranges.length > 0) {
    const match = ranges.find((r: any) => baseValue >= Number(r.min) && baseValue <= Number(r.max));
    if (match) return Math.round(baseValue * Number(match.percentage || 0) / 100);
    const sorted = [...ranges].sort((a: any, b: any) => Number(a.min) - Number(b.min));
    const last = sorted[sorted.length - 1];
    if (baseValue > Number(last.max)) return Math.round(baseValue * Number(last.percentage || 0) / 100);
    return 0;
  }

  return Math.round(baseValue * fallbackPercent / 100);
}

export function usePlatformFees() {
  const [fees, setFees] = useState<PlatformFees | null>(null);
  const [rules, setRules] = useState<CommissionRule[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetch = async () => {
      const [{ data }, { data: rulesData }] = await Promise.all([
        supabase.from("platform_fees").select("*").limit(1).single(),
        supabase.from("commission_rules").select("*"),
      ]);
      if (data) {
        setFees({
          id: data.id,
          commission_mode: (data as any).commission_mode || "buyer",
          client_fee_percent: Number(data.client_fee_percent),
          seller_fee_percent: Number(data.seller_fee_percent),
          agent_commission_percent: Number(data.agent_commission_percent),
          transport_fee_per_km: data.transport_fee_per_km,
          delivery_mode: (data as any).delivery_mode || "calculated",
          delivery_base_price: (data as any).delivery_base_price || 1500,
          delivery_base_km: Number((data as any).delivery_base_km || 3),
          delivery_extra_per_km: (data as any).delivery_extra_per_km || 300,
          min_order_amount: (data as any).min_order_amount || 0,
          commission_seller_share: Number((data as any).commission_seller_share || 0),
          commission_buyer_share: Number((data as any).commission_buyer_share || 100),
          free_delivery_threshold: Number((data as any).free_delivery_threshold || 0),
        });
      }
      setRules((rulesData as CommissionRule[]) || []);
      setLoading(false);
    };
    fetch();
  }, []);

  /** Resolve the active commission rule for a given market/seller scope */
  function resolveRule(marketId?: string | null, sellerId?: string | null): CommissionRule | null {
    if (marketId && sellerId) {
      const r = rules.find(x => x.market_id === marketId && x.seller_id === sellerId);
      if (r) return r;
    }
    if (marketId) {
      const r = rules.find(x => x.market_id === marketId && !x.seller_id);
      if (r) return r;
    }
    return rules.find(x => !x.market_id && !x.seller_id) || null;
  }

  /** Effective commission mode after resolving scoped overrides */
  const effectiveMode = (marketId?: string | null, sellerId?: string | null): string => {
    const rule = resolveRule(marketId, sellerId);
    return rule?.commission_mode || fees?.commission_mode || "buyer";
  };

  /** Apply embedded commission markup to a product price using actual rules (scoped) */
  const applyCommission = (price: number, marketId?: string | null, sellerId?: string | null): number => {
    if (!fees) return price;
    if (effectiveMode(marketId, sellerId) !== "embedded") return price;
    const rule = resolveRule(marketId, sellerId);
    const method = rule?.rule_type || "global_percentage";
    const ranges = rule?.ranges || [];
    const fallbackPct = fees.client_fee_percent + fees.seller_fee_percent;
    const commission = calculateFromRule(method, ranges, price, fallbackPct);
    return price + commission;
  };

  /** Get commission amount from a price using actual rules (scoped) */
  const getCommissionAmount = (price: number, marketId?: string | null, sellerId?: string | null): number => {
    if (!fees) return 0;
    const rule = resolveRule(marketId, sellerId);
    const method = rule?.rule_type || "global_percentage";
    const ranges = rule?.ranges || [];
    const fallbackPct = fees.client_fee_percent + fees.seller_fee_percent;
    return calculateFromRule(method, ranges, price, fallbackPct);
  };

  return { fees, loading, applyCommission, getCommissionAmount, effectiveMode, resolveRule };
}
