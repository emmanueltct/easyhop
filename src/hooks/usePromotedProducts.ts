import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export const PROMO_REASON_LABELS: Record<string, string> = {
  discount: "Discount",
  promotional: "Promo",
  recommended: "Recommended",
  trending_today: "Trending",
  trending_yesterday: "Popular",
};

let cache: Record<string, string> | null = null;
let inflight: Promise<Record<string, string>> | null = null;

const load = async (): Promise<Record<string, string>> => {
  if (cache) return cache;
  if (inflight) return inflight;
  inflight = (async () => {
    const { data } = await supabase
      .from("product_promotions")
      .select("product_id, reason, score")
      .eq("hidden", false)
      .order("score", { ascending: false });
    const map: Record<string, string> = {};
    (data || []).forEach((r: any) => {
      if (!map[r.product_id]) map[r.product_id] = r.reason;
    });
    cache = map;
    return map;
  })();
  return inflight;
};

/** Map of productId -> promotion reason for products currently promoted. */
export const usePromotedProducts = () => {
  const [promoted, setPromoted] = useState<Record<string, string>>(cache || {});

  useEffect(() => {
    let cancelled = false;
    load().then((m) => { if (!cancelled) setPromoted(m); });
    return () => { cancelled = true; };
  }, []);

  return promoted;
};
