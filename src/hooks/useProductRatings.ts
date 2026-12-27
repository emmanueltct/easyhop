import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface RatingSummary {
  average: number;
  count: number;
}

let ratingsPromise: Promise<Record<string, RatingSummary>> | null = null;

const loadRatings = () => {
  if (!ratingsPromise) {
    ratingsPromise = Promise.resolve(
      supabase
        .from("product_reviews" as any)
        .select("product_id, rating"),
    )
      .then(({ data }: any) => {
        const totals: Record<string, { sum: number; count: number }> = {};
        for (const row of (data as any[]) || []) {
          if (!row?.product_id || !Number(row.rating)) continue;
          if (!totals[row.product_id]) totals[row.product_id] = { sum: 0, count: 0 };
          totals[row.product_id].sum += Number(row.rating);
          totals[row.product_id].count += 1;
        }
        const summary: Record<string, RatingSummary> = {};
        for (const [id, value] of Object.entries(totals)) {
          summary[id] = {
            average: Math.round((value.sum / value.count) * 10) / 10,
            count: value.count,
          };
        }
        return summary;
      })
      .catch(() => ({} as Record<string, RatingSummary>));
  }
  return ratingsPromise;
};

/** Cached aggregate of product review ratings, shared across all product cards. */
export const useProductRatings = () => {
  const [ratings, setRatings] = useState<Record<string, RatingSummary>>({});
  useEffect(() => {
    let active = true;
    loadRatings().then((map) => {
      if (active) setRatings(map);
    });
    return () => { active = false; };
  }, []);
  return ratings;
};
