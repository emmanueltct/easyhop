import { useEffect, useState } from "react";
import { computeShopStatus, fetchShopSettings, getShopStatus, ShopStatus } from "@/lib/shop-status";

export const useShopStatus = (refreshMs = 60_000) => {
  const [status, setStatus] = useState<ShopStatus>(() => computeShopStatus(null));
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    const load = async (force = false) => {
      const s = await getShopStatus(force);
      if (mounted) { setStatus(s); setLoading(false); }
    };
    load(true);
    const tick = setInterval(() => {
      // recompute every minute, refresh settings every 5 min
      fetchShopSettings(false).then(s => mounted && setStatus(computeShopStatus(s)));
    }, refreshMs);
    return () => { mounted = false; clearInterval(tick); };
  }, [refreshMs]);

  return { status, loading };
};
