import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";

interface CommissionRule {
  id: string;
  market_id: string | null;
  rule_type: string;
  ranges: any[];
}

interface CommissionResult {
  sellerPrice: number;
  displayPrice: number;
  commissionAmount: number;
  agentFee: number;
  platformFee: number;
  method: string;
}

export function useCommissionCalculator() {
  const [rules, setRules] = useState<CommissionRule[]>([]);
  const [platformFees, setPlatformFees] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetch = async () => {
      const [{ data: rulesData }, { data: feesData }] = await Promise.all([
        supabase.from("commission_rules").select("*"),
        supabase.from("platform_fees").select("*").limit(1).single(),
      ]);
      setRules((rulesData || []) as CommissionRule[]);
      setPlatformFees(feesData);
      setLoading(false);
    };
    fetch();
  }, []);

  const calculateCommission = useCallback(
    (sellerPrice: number, marketId?: string): CommissionResult => {
      const agentPct = platformFees ? Number(platformFees.agent_commission_percent || 0) : 0;

      if (!platformFees || platformFees.commission_mode !== "embedded") {
        return {
          sellerPrice,
          displayPrice: sellerPrice,
          commissionAmount: 0,
          agentFee: 0,
          platformFee: 0,
          method: "none",
        };
      }

      // Priority: market-specific rule > global rule > platform_fees fallback
      const marketRule = marketId
        ? rules.find((r) => r.market_id === marketId)
        : null;
      const globalRule = rules.find((r) => !r.market_id);
      const activeRule = marketRule || globalRule;

      let commission = 0;
      let method = "";

      if (activeRule) {
        const ranges = Array.isArray(activeRule.ranges) ? activeRule.ranges : [];

        if (activeRule.rule_type === "global_percentage" && ranges.length > 0) {
          const pct = Number(ranges[0]?.value || 0);
          commission = Math.round(sellerPrice * pct / 100);
          method = `global_percentage_${pct}%`;
        } else if (activeRule.rule_type === "fixed_by_range") {
          const match = ranges.find((r: any) => sellerPrice >= Number(r.min) && sellerPrice <= Number(r.max));
          if (match) {
            commission = Number(match.value || 0);
            method = `fixed_range_${match.min}-${match.max}`;
          }
        } else if (activeRule.rule_type === "percentage_by_range") {
          const match = ranges.find((r: any) => sellerPrice >= Number(r.min) && sellerPrice <= Number(r.max));
          if (match) {
            const pct = Number(match.value || 0);
            commission = Math.round(sellerPrice * pct / 100);
            method = `percentage_range_${pct}%_${match.min}-${match.max}`;
          }
        }
      }

      // Fallback to platform_fees percentage
      if (commission === 0 && !activeRule) {
        const totalPct = Number(platformFees.client_fee_percent || 0) + Number(platformFees.seller_fee_percent || 0);
        commission = Math.round(sellerPrice * totalPct / 100);
        method = `platform_fallback_${totalPct}%`;
      }

      const agentFee = Math.round(commission * agentPct / 100);
      const platformFeeAmt = commission - agentFee;

      return {
        sellerPrice,
        displayPrice: sellerPrice + commission,
        commissionAmount: commission,
        agentFee,
        platformFee: platformFeeAmt,
        method,
      };
    },
    [rules, platformFees]
  );

  /** Simple wrapper: returns display price for embedded mode */
  const applyCommission = useCallback(
    (sellerPrice: number, marketId?: string): number => {
      return calculateCommission(sellerPrice, marketId).displayPrice;
    },
    [calculateCommission]
  );

  return { calculateCommission, applyCommission, loading, platformFees, rules };
}