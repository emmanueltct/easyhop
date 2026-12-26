import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ChevronLeft, ChevronRight, Sparkles } from "lucide-react";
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
    <section className="soko-promo-section border-y bg-gradient-to-r from-primary/5 via-background to-secondary/10 py-6">
      <div className="container">
        <div className="soko-section-heading">
          <div>
            <span className="soko-kicker">A LITTLE SOMETHING SPECIAL</span>
            <h2><Sparkles className="mr-2 inline h-5 w-5 text-primary" />Fresh finds & good deals</h2>
            <p>Customer favorites from trusted local sellers</p>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" aria-label="Previous offers" onClick={() => scrollBy(-1)} className="hidden h-8 w-8 items-center justify-center rounded-full border bg-card text-muted-foreground hover:text-foreground sm:flex"><ChevronLeft className="h-4 w-4" /></button>
            <button type="button" aria-label="Next offers" onClick={() => scrollBy(1)} className="hidden h-8 w-8 items-center justify-center rounded-full border bg-card text-muted-foreground hover:text-foreground sm:flex"><ChevronRight className="h-4 w-4" /></button>
            <Link to="/products" className="soko-text-link">See all <ArrowRight size={15} /></Link>
          </div>
        </div>
        <div ref={scrollerRef} onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onTouchStart={() => setPaused(true)} className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:mx-0 sm:px-0">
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
