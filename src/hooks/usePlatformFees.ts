import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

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
}

export function usePlatformFees() {
  const [fees, setFees] = useState<PlatformFees | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetch = async () => {
      const { data } = await supabase.from("platform_fees").select("*").limit(1).single();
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
        });
      }
      setLoading(false);
    };
    fetch();
  }, []);

  /** Apply embedded commission markup to a price if mode is "embedded" */
  const applyCommission = (price: number): number => {
    if (!fees || fees.commission_mode !== "embedded") return price;
    const totalCommission = fees.client_fee_percent + fees.seller_fee_percent;
    return Math.round(price * (1 + totalCommission / 100));
  };

  /** Get commission amount from a price */
  const getCommissionAmount = (price: number): number => {
    if (!fees) return 0;
    const totalCommission = fees.client_fee_percent + fees.seller_fee_percent;
    return Math.round(price * totalCommission / 100);
  };

  return { fees, loading, applyCommission, getCommissionAmount };
}
