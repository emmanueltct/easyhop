import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

type Item = { product_id?: string | null; variation_id?: string | null; image_url?: string | null; product_name?: string };

const cache = new Map<string, Promise<string | null>>();
const isUuid = (v?: string | null) => !!v && /^[0-9a-f-]{36}$/i.test(v);

/** Selected option image → seller listing photo → product image. Cached per item. */
function resolve(item: Item): Promise<string | null> {
  const key = `${item.product_id || ""}:${item.variation_id || ""}`;
  if (!cache.has(key)) {
    cache.set(key, (async () => {
      if (isUuid(item.variation_id)) {
        const { data: v } = await supabase.from("product_variations")
          .select("option_image, product_market_listings(seller_image_url, product_id, products(image_url))")
          .eq("id", item.variation_id!).maybeSingle();
        const l: any = (v as any)?.product_market_listings;
        const src = v?.option_image || l?.seller_image_url || l?.products?.image_url;
        if (src) return src;
      }
      if (isUuid(item.product_id)) {
        const { data: p } = await supabase.from("products").select("image_url").eq("id", item.product_id!).maybeSingle();
        return p?.image_url || null;
      }
      return null;
    })().catch(() => null));
  }
  return cache.get(key)!;
}

export default function OrderItemThumb({ item, className = "h-10 w-10" }: { item: Item; className?: string }) {
  const [src, setSrc] = useState<string | null>(item.image_url || null);
  useEffect(() => {
    if (item.image_url) { setSrc(item.image_url); return; }
    let on = true;
    resolve(item).then((s) => on && setSrc(s));
    return () => { on = false; };
  }, [item.image_url, item.product_id, item.variation_id]);
  return (
    <div className={`${className} shrink-0 overflow-hidden rounded-md bg-muted`}>
      {src ? <img src={src} alt={item.product_name || "Product"} loading="lazy" className="h-full w-full object-cover" />
        : <div className="flex h-full w-full items-center justify-center text-sm">🛒</div>}
    </div>
  );
}
