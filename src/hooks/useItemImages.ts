import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

type ItemRef = { product_id?: string | null; variation_id?: string | null; image_url?: string | null };

/**
 * Resolves the image for ordered/cart items, keyed by `${product_id}:${variation_id}`.
 * Priority: stored image_url → selected option image → seller listing photo → product image.
 */
export function useItemImages(items: ItemRef[] | null | undefined) {
  const [map, setMap] = useState<Record<string, string>>({});
  const key = (items || []).map((i) => `${i.product_id}:${i.variation_id}`).sort().join("|");

  useEffect(() => {
    const list = items || [];
    if (list.length === 0) { setMap({}); return; }
    let cancelled = false;
    (async () => {
      const productIds = [...new Set(list.map((i) => i.product_id).filter(Boolean))] as string[];
      const variationIds = [...new Set(list.map((i) => i.variation_id).filter((v) => v && /^[0-9a-f-]{36}$/i.test(v)))] as string[];
      const [{ data: prods }, { data: vars }] = await Promise.all([
        productIds.length ? supabase.from("products").select("id, image_url").in("id", productIds) : Promise.resolve({ data: [] as any[] }),
        variationIds.length ? supabase.from("product_variations").select("id, option_image, listing_id").in("id", variationIds) : Promise.resolve({ data: [] as any[] }),
      ]);
      const listingIds = [...new Set((vars || []).map((v: any) => v.listing_id))] as string[];
      const { data: listings } = listingIds.length
        ? await supabase.from("product_market_listings").select("id, seller_image_url").in("id", listingIds)
        : { data: [] as any[] };
      const prodImg: Record<string, string> = {};
      (prods || []).forEach((p: any) => { if (p.image_url) prodImg[p.id] = p.image_url; });
      const listImg: Record<string, string> = {};
      (listings || []).forEach((l: any) => { if (l.seller_image_url) listImg[l.id] = l.seller_image_url; });
      const varImg: Record<string, string> = {};
      (vars || []).forEach((v: any) => { const s = v.option_image || listImg[v.listing_id]; if (s) varImg[v.id] = s; });
      const out: Record<string, string> = {};
      list.forEach((i) => {
        const src = i.image_url || (i.variation_id && varImg[i.variation_id]) || (i.product_id && prodImg[i.product_id]);
        if (src) out[`${i.product_id}:${i.variation_id}`] = src;
      });
      if (!cancelled) setMap(out);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const get = (i: ItemRef) => i.image_url || map[`${i.product_id}:${i.variation_id}`] || null;
  return get;
}
