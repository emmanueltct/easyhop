import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ShoppingBag } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useCategories, useProducts } from "@/hooks/useProducts";
import ProductCard from "./ProductCard";
import ProductGridSkeleton from "@/components/shared/ProductGridSkeleton";
import EmptyState from "@/components/shared/EmptyState";
import { Button } from "@/components/ui/button";

const FeaturedProducts = () => {
  const { products, loading } = useProducts();
  const { categories, loading: categoriesLoading } = useCategories();
  const [selectedCategory, setSelectedCategory] = useState("all");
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

  const activeCategory =
    selectedCategory !== "all" && categories.some((c) => c.id === selectedCategory)
      ? selectedCategory
      : "all";

  const sortedProducts = useMemo(() => {
    const rank = new Map(promotedIds.map((id, index) => [id, index]));
    return [...products].sort(
      (a, b) => (rank.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (rank.get(b.id) ?? Number.MAX_SAFE_INTEGER),
    );
  }, [products, promotedIds]);

  const filteredProducts = sortedProducts.filter(
    (product) => activeCategory === "all" || product.categoryId === activeCategory,
  );
  const visibleProducts = filteredProducts.slice(0, 8);
  const tabs = categories.slice(0, 5);
  const busy = loading || categoriesLoading;

  return (
    <section className="container py-6 sm:py-14" id="deals">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4 sm:mb-6">
        <div className="max-w-2xl">
          <p className="mb-2 inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-primary">
            <span className="h-1.5 w-1.5 rounded-full bg-secondary" aria-hidden="true" />
            Fresh from the market
          </p>
          <h2 className="text-balance text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            Fresh deals<span className="hidden sm:inline"> &amp; everyday favourites</span>
          </h2>
          <p className="mt-1.5 hidden max-w-xl text-pretty text-sm text-muted-foreground sm:block sm:text-[15px]">
            Seasonal picks and kitchen staples from trusted local sellers.
          </p>
        </div>
        <Link
          to="/products"
          className="group inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border bg-card px-4 py-2 text-sm font-semibold text-primary shadow-soft transition-all duration-200 hover:border-primary hover:bg-primary hover:text-primary-foreground"
        >
          View all
          <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
        </Link>
      </div>

      {tabs.length > 0 && (
        <div className="-mx-4 mb-6 hidden gap-2 overflow-x-auto px-4 pb-1 scrollbar-none sm:mx-0 sm:flex sm:px-0" role="tablist" aria-label="Filter products by category">
          <button
            type="button"
            role="tab"
            aria-selected={activeCategory === "all"}
            onClick={() => setSelectedCategory("all")}
            className={`whitespace-nowrap rounded-full border px-4 py-2 text-[13px] font-semibold transition-colors ${
              activeCategory === "all"
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-muted-foreground hover:border-primary/30 hover:text-primary"
            }`}
          >
            All
          </button>
          {tabs.map((category) => (
            <button
              key={category.id}
              type="button"
              role="tab"
              aria-selected={activeCategory === category.id}
              onClick={() => setSelectedCategory(category.id)}
              className={`whitespace-nowrap rounded-full border px-4 py-2 text-[13px] font-semibold transition-colors ${
                activeCategory === category.id
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-muted-foreground hover:border-primary/30 hover:text-primary"
              }`}
            >
              {category.name}
            </button>
          ))}
        </div>
      )}

      {busy ? (
        <ProductGridSkeleton count={8} />
      ) : visibleProducts.length === 0 ? (
        <EmptyState
          icon={ShoppingBag}
          title={activeCategory === "all" ? "No products available yet" : "No products in this category yet"}
          description={
            activeCategory === "all"
              ? "Fresh products from local sellers will appear here as soon as they are listed."
              : "Try another category or browse everything available from local markets."
          }
          action={
            activeCategory !== "all" ? (
              <Button variant="outline" className="rounded-full" onClick={() => setSelectedCategory("all")}>
                Show all products
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          {/* Mobile: swipeable deals rail */}
          <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 scrollbar-none sm:hidden">
            {visibleProducts.slice(0, 6).map((product, index) => (
              <div key={product.id} className="w-[46%] min-w-[162px] max-w-[200px] shrink-0 snap-start">
                <ProductCard product={product} index={index} />
              </div>
            ))}
          </div>
          {/* Tablet / desktop: grid */}
          <div className="hidden sm:grid sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
            {visibleProducts.map((product, index) => (
              <ProductCard key={product.id} product={product} index={index} />
            ))}
          </div>
        </>
      )}
    </section>
  );
};

export default FeaturedProducts;
