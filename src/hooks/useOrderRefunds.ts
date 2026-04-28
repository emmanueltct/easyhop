import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { createRefundLookup } from "@/lib/refund-utils";

export interface OrderRefundInfo {
  totalRefunded: number;
  status: string | null; // pending | processing | refunded | rejected
  itemRefunds: Array<{
    product_name: string;
    quantity: number;
    refund_amount: number;
    reason?: string | null;
    seller_id?: string | null;
    product_id?: string | null;
    order_item_status_id?: string | null;
  }>;
  isRefundedItem: (item: any) => boolean;
  getRefundAmount: (item: any) => number;
  loading: boolean;
}

export function useOrderRefunds(orderId?: string | null): OrderRefundInfo {
  const [info, setInfo] = useState<OrderRefundInfo>({
    totalRefunded: 0,
    status: null,
    itemRefunds: [],
    isRefundedItem: () => false,
    getRefundAmount: () => 0,
    loading: !!orderId,
  });

  useEffect(() => {
    if (!orderId) {
      setInfo((p) => ({ ...p, loading: false }));
      return;
    }
    let cancelled = false;
    (async () => {
      const { data: refunds } = await supabase
        .from("refunds")
        .select("id, status, total_refund_amount, created_at")
        .eq("order_id", orderId)
        .order("created_at", { ascending: false });

      const refundIds = (refunds || []).map((r: any) => r.id);
      let items: any[] = [];
      if (refundIds.length > 0) {
        const { data } = await supabase
          .from("refund_items")
          .select("*")
          .in("refund_id", refundIds);
        items = data || [];
      }

      const { data: itemStatuses } = await supabase
        .from("order_item_statuses")
        .select("*")
        .eq("order_id", orderId);

      const enriched = (refunds || []).map((r: any) => ({
        ...r,
        refund_items: items.filter((it) => it.refund_id === r.id),
      }));

      const lookup = createRefundLookup(enriched, itemStatuses || []);
      const totalRefunded = (refunds || []).reduce(
        (s: number, r: any) => s + (r.total_refund_amount || 0),
        0
      );
      // Latest non-rejected refund status, fall back to latest
      const latest = (refunds || []).find((r: any) => r.status !== "rejected") || (refunds || [])[0];

      if (!cancelled) {
        setInfo({
          totalRefunded,
          status: latest?.status || null,
          itemRefunds: items.map((i) => ({
            product_name: i.product_name,
            quantity: i.quantity,
            refund_amount: i.refund_amount,
            reason: i.reason,
            seller_id: i.seller_id,
            product_id: i.product_id,
            order_item_status_id: i.order_item_status_id,
          })),
          isRefundedItem: (item: any) => lookup.isRefunded(item),
          getRefundAmount: (item: any) => lookup.getRefundAmount(item),
          loading: false,
        });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [orderId]);

  return info;
}
