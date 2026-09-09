import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Sparkles } from "lucide-react";

interface Props {
  productId: string;
}

interface RecItem {
  id: string;
  name: string;
  image_url: string | null;
  fromPrice: number | null;
}

const RecommendedProducts = ({ productId }: Props) => {
  const [items, setItems] = useState<RecItem[]>([]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const { data: recs } = await (supabase as any)
        .from("product_recommendations")
        .select("recommended_product_id")
        .eq("product_id", productId);

      const ids = [...new Set((recs || []).map((r: any) => r.recommended_product_id))] as string[];
      if (ids.length === 0) { if (!cancelled) setItems([]); return; }

      const { data: prods } = await supabase
        .from("products").select("id, name, image_url").in("id", ids);

      const { data: listings } = await supabase
        .from("product_market_listings").select("id, product_id")
        .in("product_id", ids).neq("status", "hidden");

      const listingIds = (listings || []).map((l: any) => l.id);
      let variations: any[] = [];
      if (listingIds.length > 0) {
        const { data: vars } = await supabase
          .from("product_variations").select("listing_id, price").in("listing_id", listingIds);
        variations = vars || [];
      }

      const result: RecItem[] = (prods || []).map((p: any) => {
        const myListingIds = (listings || []).filter((l: any) => l.product_id === p.id).map((l: any) => l.id);
        const prices = variations.filter(v => myListingIds.includes(v.listing_id)).map(v => v.price);
        return {
          id: p.id, name: p.name, image_url: p.image_url,
          fromPrice: prices.length ? Math.min(...prices) : null,
        };
      });
      if (!cancelled) setItems(result);
    };
    load();
    return () => { cancelled = true; };
  }, [productId]);

  if (items.length === 0) return null;

  return (
    <section className="mt-10">
      <div className="mb-3 flex items-center gap-2">
        <Sparkles className="h-5 w-5 text-primary" />
        <h2 className="text-lg font-bold text-foreground">Goes well with this</h2>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {items.map(item => (
          <Link
            key={item.id}
            to={`/product/${item.id}`}
            className="group overflow-hidden rounded-xl border bg-card shadow-sm transition-shadow hover:shadow-md"
          >
            <div className="aspect-[4/3] overflow-hidden bg-muted">
              {item.image_url
                ? <img src={item.image_url} alt={item.name} loading="lazy"
                    className="h-full w-full object-cover transition-transform group-hover:scale-105" />
                : <div className="flex h-full w-full items-center justify-center text-xs text-muted-foreground">No image</div>}
            </div>
            <div className="p-3">
              <p className="truncate text-sm font-semibold text-foreground">{item.name}</p>
              {item.fromPrice != null && (
                <p className="text-xs text-muted-foreground">from {item.fromPrice.toLocaleString()} RWF</p>
              )}
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
};

export default RecommendedProducts;
