import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Sparkles, Flame, Tag, ThumbsUp, TrendingUp, ChevronLeft, ChevronRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

interface PromoRow {
  id: string;
  reason: string;
  score: number;
  product: {
    id: string;
    name: string;
    image_url: string | null;
    description: string | null;
  } | null;
}

const REASON_META: Record<string, { label: string; icon: React.ComponentType<{ className?: string }>; className: string }> = {
  discount: { label: "Discount", icon: Tag, className: "bg-rose-100 text-rose-700 border-rose-200" },
  promotional: { label: "Promotional", icon: Sparkles, className: "bg-amber-100 text-amber-700 border-amber-200" },
  recommended: { label: "Recommended", icon: ThumbsUp, className: "bg-emerald-100 text-emerald-700 border-emerald-200" },
  trending_today: { label: "Trending today", icon: Flame, className: "bg-orange-100 text-orange-700 border-orange-200" },
  trending_yesterday: { label: "Trending yesterday", icon: TrendingUp, className: "bg-sky-100 text-sky-700 border-sky-200" },
};

export default function PromotionsSection() {
  const [promos, setPromos] = useState<PromoRow[]>([]);
  const [loading, setLoading] = useState(true);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("product_promotions")
        .select("id, reason, score, product:products(id, name, image_url, description)")
        .eq("hidden", false)
        .order("score", { ascending: false })
        .limit(16);
      setPromos(((data as any) || []).filter((r: PromoRow) => r.product));
      setLoading(false);
    })();
  }, []);

  const scrollBy = (dir: 1 | -1) => {
    const el = scrollerRef.current;
    if (!el) return;
    const step = el.clientWidth * 0.9;
    const next = el.scrollLeft + dir * step;
    const max = el.scrollWidth - el.clientWidth - 4;
    el.scrollTo({ left: next > max ? 0 : next < 0 ? max : next, behavior: "smooth" });
  };

  // Auto slide
  useEffect(() => {
    if (paused || promos.length < 2) return;
    const t = setInterval(() => scrollBy(1), 4000);
    return () => clearInterval(t);
  }, [paused, promos.length]);

  if (loading) return null;
  if (promos.length === 0) return null;

  return (
    <section className="border-y bg-gradient-to-r from-primary/5 via-background to-secondary/10 py-6">
      <div className="container">
        <div className="mb-3 flex items-end justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-foreground sm:text-xl">
              <Sparkles className="h-5 w-5 text-primary" />
              On promotion now
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">Discounted, trending and recommended picks</p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              aria-label="Previous promotions"
              onClick={() => scrollBy(-1)}
              className="hidden h-8 w-8 items-center justify-center rounded-full border bg-card text-muted-foreground transition-colors hover:text-foreground sm:flex"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Next promotions"
              onClick={() => scrollBy(1)}
              className="hidden h-8 w-8 items-center justify-center rounded-full border bg-card text-muted-foreground transition-colors hover:text-foreground sm:flex"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <Link to="/products" className="whitespace-nowrap text-sm font-semibold text-primary hover:underline">
              See all →
            </Link>
          </div>
        </div>

        <div
          ref={scrollerRef}
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onTouchStart={() => setPaused(true)}
          className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:mx-0 sm:px-0"
        >
          {promos.map((p) => {
            const meta = REASON_META[p.reason] || REASON_META.recommended;
            const Icon = meta.icon;
            return (
              <Link
                key={p.id}
                to={`/products/${p.product!.id}`}
                className="group relative w-[46%] shrink-0 snap-start overflow-hidden rounded-2xl border bg-card shadow-sm transition-shadow hover:shadow-md sm:w-[31%] lg:w-[23%]"
              >
                <div className="aspect-[4/3] w-full overflow-hidden bg-muted">
                  {p.product!.image_url ? (
                    <img
                      src={p.product!.image_url}
                      alt={p.product!.name}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      loading="lazy"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-3xl">🛒</div>
                  )}
                </div>
                <span className={`absolute left-2 top-2 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${meta.className}`}>
                  <Icon className="h-3 w-3" />
                  {meta.label}
                </span>
                <div className="p-2.5">
                  <p className="line-clamp-2 text-sm font-semibold leading-snug text-foreground">{p.product!.name}</p>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
