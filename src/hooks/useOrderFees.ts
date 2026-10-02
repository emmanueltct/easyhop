import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export type OrderFeeType = {
  id: string; name: string; code: string; amount: number; active: boolean;
  applies_to: "all" | "delivery_only"; sort_order: number;
};

export function useOrderFees() {
  const [fees, setFees] = useState<OrderFeeType[]>([]);
  const [loading, setLoading] = useState(true);
  const reload = async () => {
    const { data } = await (supabase as any).from("order_fee_types").select("*").order("sort_order").order("name");
    setFees((data as OrderFeeType[]) || []);
    setLoading(false);
  };
  useEffect(() => { reload(); }, []);
  return { fees, loading, reload };
}

/** Active fees applicable to a fulfillment choice. */
export const applicableFees = (fees: OrderFeeType[], isDelivery: boolean) =>
  fees.filter((f) => f.active && (f.applies_to === "all" || isDelivery));
