import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ShoppingBag } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useProducts } from "@/hooks/useProducts";
import ProductCard from "./ProductCard";
import ProductGridSkeleton from "@/components/shared/ProductGridSkeleton";
import EmptyState from "@/components/shared/EmptyState";

const FeaturedProducts = () => {
  const { products, loading } = useProducts();
  const [promotedIds, setPromotedIds] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from("product_promotions")
        .select("id, product:products(id)")
        .eq("hidden", false)
        .order("score", { ascending: false })
        .limit(24);
      if (!cancelled) {
        const ids = ((data as any[]) || [])
          .map((row) => row.product?.id)
          .filter((id): id is string => typeof id === "string");
        setPromotedIds(ids);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const sortedProducts = useMemo(() => {
    const rank = new Map(promotedIds.map((id, index) => [id, index]));
    return [...products].sort(
      (a, b) => (rank.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (rank.get(b.id) ?? Number.MAX_SAFE_INTEGER),
    );
  }, [products, promotedIds]);

  const visibleProducts = sortedProducts.slice(0, 12);

  return (
    <section className="container pb-6 pt-3 sm:py-10 md:py-12" id="deals">
      <div className="mb-4 flex items-end justify-between gap-3 sm:mb-8 sm:gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-foreground md:text-3xl">Popular Products</h2>
          <p className="mt-1 hidden text-sm text-muted-foreground sm:block sm:text-base">Best-selling items from local markets</p>
        </div>
        <Link
          to="/products"
          className="inline-flex shrink-0 items-center gap-1 text-[13px] font-bold text-primary transition-colors hover:text-primary/80 sm:hidden"
        >
          See all <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
        <Link
          to="/products"
          className="hidden shrink-0 items-center gap-1 text-sm font-semibold text-primary transition-colors hover:text-primary/80 sm:flex"
        >
          View All <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      {loading ? (
        <ProductGridSkeleton count={12} className="xl:grid-cols-6" />
      ) : visibleProducts.length === 0 ? (
        <EmptyState
          icon={ShoppingBag}
          title="No products available yet"
          description="Fresh products from local sellers will appear here as soon as they are listed."
        />
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 xl:grid-cols-6">
          {visibleProducts.map((product, index) => (
            <div key={product.id} className={index >= 8 ? "hidden sm:block" : undefined}>
              <ProductCard product={product} index={index} />
            </div>
          ))}
        </div>
      )}
    </section>
  );
};

export default FeaturedProducts;
