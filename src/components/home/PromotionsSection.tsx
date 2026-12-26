import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useProducts } from "@/hooks/useProducts";
import ProductCard from "@/components/home/ProductCard";

interface PromoRow {
  id: string;
  product: { id: string } | null;
}

export default function PromotionsSection() {
  const [promos, setPromos] = useState<PromoRow[]>([]);
  const [loading, setLoading] = useState(true);
  const { products, loading: productsLoading } = useProducts();
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from("product_promotions")
        .select("id, product:products(id)")
        .eq("hidden", false)
        .order("score", { ascending: false })
        .limit(16);
      if (!cancelled) {
        setPromos(((data as any) || []).filter((row: PromoRow) => row.product));
        setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const promotedProducts = promos
    .map((promo) => products.find((product) => product.id === promo.product?.id))
    .filter((product) => product && product.marketPrices.some((market) => market.status === "active" && market.variations.length > 0));

  const scrollBy = useCallback((direction: 1 | -1) => {
    const element = scrollerRef.current;
    if (!element) return;
    const step = element.clientWidth * 0.9;
    const next = element.scrollLeft + direction * step;
    const max = element.scrollWidth - element.clientWidth - 4;
    element.scrollTo({ left: next > max ? 0 : next < 0 ? max : next, behavior: "smooth" });
  }, []);

  useEffect(() => {
    if (paused || promotedProducts.length < 2) return;
    const timer = setInterval(() => scrollBy(1), 5000);
    return () => clearInterval(timer);
  }, [paused, promotedProducts.length, scrollBy]);

  if (loading || productsLoading || promotedProducts.length === 0) return null;

  return (
    <section className="border-y border-border/70 bg-brand-surface py-10 sm:py-12">
      <div className="container">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4 sm:mb-8">
          <div className="max-w-2xl">
            <p className="mb-2 inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-primary">
              <span className="h-1.5 w-1.5 rounded-full bg-secondary" aria-hidden="true" />
              A little something special
            </p>
            <h2 className="text-balance text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
              Fresh finds &amp; good deals
            </h2>
            <p className="mt-1.5 text-pretty text-sm text-muted-foreground sm:text-[15px]">
              Customer favorites from trusted local sellers
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Previous offers"
              onClick={() => scrollBy(-1)}
              className="hidden h-9 w-9 items-center justify-center rounded-full border border-border bg-card text-muted-foreground shadow-soft transition-colors hover:border-primary hover:bg-primary hover:text-primary-foreground sm:flex"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Next offers"
              onClick={() => scrollBy(1)}
              className="hidden h-9 w-9 items-center justify-center rounded-full border border-border bg-card text-muted-foreground shadow-soft transition-colors hover:border-primary hover:bg-primary hover:text-primary-foreground sm:flex"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <Link
              to="/products"
              className="group inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-4 py-2 text-sm font-semibold text-primary shadow-soft transition-all hover:border-primary hover:bg-primary hover:text-primary-foreground"
            >
              See all
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </Link>
          </div>
        </div>

        <div
          ref={scrollerRef}
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onTouchStart={() => setPaused(true)}
          className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 scrollbar-none sm:mx-0 sm:gap-4 sm:px-0"
        >
          {promotedProducts.map((product, index) => product ? (
            <div key={product.id} className="w-[48%] shrink-0 snap-start sm:w-[31%] lg:w-[23%]">
              <ProductCard product={product} index={index} />
            </div>
          ) : null)}
        </div>
      </div>
    </section>
  );
}
