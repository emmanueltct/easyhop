import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

const LOOKUP_ERROR_MESSAGE = "Seller availability could not be verified. Please try again shortly.";

export function useSellerPurchaseLocks(sellerIds: Array<string | null | undefined>) {
  const sellerIdsKey = [...new Set(sellerIds.filter((id): id is string => !!id))].sort().join(",");
  const [messages, setMessages] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const ids = sellerIdsKey ? sellerIdsKey.split(",") : [];
    if (ids.length === 0) {
      setMessages({});
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    (supabase as any).from("cart_purchase_locks").select("seller_id, message").in("seller_id", ids)
      .then(({ data, error }: any) => {
        if (!active) return;
        if (error) {
          setMessages(Object.fromEntries(ids.map(id => [id, LOOKUP_ERROR_MESSAGE])));
        } else {
          setMessages(Object.fromEntries((data || []).map((lock: any) => [lock.seller_id, lock.message])));
        }
        setLoading(false);
      });

    return () => { active = false; };
  }, [sellerIdsKey]);

  return { messages, loading };
}
