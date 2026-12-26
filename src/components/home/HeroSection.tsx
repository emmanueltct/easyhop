import { useMemo } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, BadgeCheck, MapPin, ShoppingBag, Sprout, Sun } from "lucide-react";
import heroProduce from "@/assets/hero-produce.jpg";
import { useMarkets } from "@/hooks/useMarkets";
import { useProducts } from "@/hooks/useProducts";
import { useShopStatus } from "@/hooks/useShopStatus";
import { Button } from "@/components/ui/button";

const HeroSection = () => {
  const { status } = useShopStatus();
  const { markets } = useMarkets();
  const { products } = useProducts();

  const featuredPick = useMemo(() => {
    for (const product of products) {
      const listing = product.marketPrices.find(
        (mp) => mp.status === "active" && !mp.closed && mp.variations.length > 0,
      );
      if (!listing) continue;
      const prices = listing.variations
        .map((variation) => Number(variation.price))
        .filter((price) => Number.isFinite(price) && price > 0);
      if (!prices.length) continue;
      return { product, listing, price: Math.min(...prices) };
    }
    return null;
  }, [products]);

  const featuredMarket = (featuredPick && markets.find((m) => m.id === featuredPick.listing.marketId)) || markets[0];

  const sellerCount = useMemo(() => {
    if (!featuredMarket) return 0;
    const ids = new Set<string>();
    for (const product of products) {
      for (const listing of product.marketPrices) {
        if (listing.marketId === featuredMarket.id) ids.add(listing.sellerId);
      }
    }
    return ids.size;
  }, [featuredMarket, products]);

  return (
    <section className="bg-background pt-4 sm:pt-6">
      <div className="container">
        <div className="relative grid overflow-hidden rounded-[1.75rem] border border-border/70 bg-gradient-to-br from-accent via-background to-accent shadow-card sm:rounded-[2rem] lg:grid-cols-[1.04fr_.96fr]">
          <motion.div
            className="flex flex-col items-start justify-center px-5 py-8 sm:px-10 sm:py-10 lg:py-14 lg:pl-14 lg:pr-8"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          >
            <span className="inline-flex items-center gap-2 rounded-full border border-primary/15 bg-card px-3.5 py-2 text-[11px] font-bold uppercase tracking-[0.14em] text-primary shadow-soft">
              <span className="h-2 w-2 rounded-full bg-secondary" aria-hidden="true" />
              Fresher · Cheaper · Closer
            </span>

            <h1 className="mt-5 text-balance text-[2.1rem] font-extrabold leading-[1.02] tracking-[-0.04em] text-foreground sm:text-5xl lg:text-[3.45rem] xl:text-[3.65rem]">
              The market&apos;s best,
              <span className="block text-primary">at your door.</span>
            </h1>

            <p className="mt-4 max-w-lg text-pretty text-[15px] leading-relaxed text-muted-foreground sm:text-base">
              Hand-picked produce from Kigali&apos;s local markets — ordered in minutes, packed fresh and delivered to you the same day.
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Button asChild size="lg" className="h-[54px] rounded-2xl px-6 text-[15px]">
                <Link to="/products">
                  <ShoppingBag className="h-[18px] w-[18px]" aria-hidden="true" /> Shop fresh picks
                  <ArrowRight className="h-[18px] w-[18px]" aria-hidden="true" />
                </Link>
              </Button>
              <Link
                to="/markets"
                className="inline-flex h-[54px] items-center gap-2 rounded-2xl border border-border bg-card px-5 text-[15px] font-semibold text-foreground shadow-soft transition-colors hover:border-primary/30"
              >
                <MapPin className="h-[17px] w-[17px] text-primary" aria-hidden="true" /> Explore markets
              </Link>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] font-medium text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <Sprout className="h-4 w-4 text-secondary" aria-hidden="true" /> Fresh from local markets
              </span>
              <span className="inline-flex items-center gap-1.5">
                <BadgeCheck className="h-4 w-4 text-secondary" aria-hidden="true" /> Fair, transparent prices
              </span>
              {status.settings && (
                <span className="inline-flex items-center gap-2">
                  <span
                    className={`h-2 w-2 rounded-full ${status.open ? "bg-secondary" : "bg-destructive"}`}
                    aria-hidden="true"
                  />
                  {status.open ? "Taking orders now" : "Ordering currently unavailable"}
                </span>
              )}
            </div>
          </motion.div>

          <motion.div
            className="relative min-h-[300px] sm:min-h-[400px] lg:min-h-[560px]"
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.6, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
          >
            <img
              src={heroProduce}
              alt="A colorful selection of fresh produce at a local market"
              {...({ fetchpriority: "high" } as Record<string, string>)}
              className="absolute inset-0 h-full w-full object-cover"
            />
            <div
              className="absolute inset-0 bg-gradient-to-r from-accent via-accent/0 to-transparent"
              aria-hidden="true"
            />
            <div
              className="absolute inset-0 bg-gradient-to-t from-brand-ink/60 via-brand-ink/5 to-transparent"
              aria-hidden="true"
            />

            <span className="absolute left-4 top-4 z-10 inline-flex items-center gap-1.5 rounded-full bg-card/90 px-3.5 py-2 text-xs font-bold text-primary shadow-soft backdrop-blur sm:left-6 sm:top-6">
              <Sun className="h-4 w-4" aria-hidden="true" /> Fresh picked today
            </span>

            <span
              className="absolute right-4 top-4 z-10 flex h-20 w-20 rotate-[8deg] flex-col items-center justify-center rounded-full border-[3px] border-primary-foreground/50 bg-brand-citrus text-center text-[10px] font-extrabold uppercase leading-[1.2] tracking-[0.12em] text-brand-ink shadow-lift sm:right-6 sm:top-6 sm:h-24 sm:w-24"
              aria-hidden="true"
            >
              <span>Fresh</span>
              <span>every</span>
              <span>day</span>
            </span>

            <div className="absolute inset-x-3.5 bottom-3.5 z-10 flex items-center justify-between gap-3 rounded-2xl border border-primary-foreground/60 bg-card/95 px-3.5 py-3 shadow-lift backdrop-blur sm:inset-x-6 sm:bottom-6">
              <div className="flex min-w-0 items-center gap-3">
                <img
                  src={featuredMarket?.image_url || heroProduce}
                  alt={featuredMarket?.name || "Local market"}
                  loading="lazy"
                  className="h-11 w-11 shrink-0 rounded-xl object-cover"
                />
                <div className="min-w-0">
                  <p className="truncate text-[13.5px] font-bold leading-tight text-foreground">
                    {featuredMarket?.name || "Local markets"}
                  </p>
                  <p className="mt-0.5 flex items-center gap-1 truncate text-[11.5px] text-muted-foreground">
                    <BadgeCheck className="h-3 w-3 shrink-0 text-secondary" aria-hidden="true" />
                    {status.settings && status.open ? "Open today" : "Fresh picks daily"}
                    {sellerCount > 0 ? ` · ${sellerCount} verified seller${sellerCount === 1 ? "" : "s"}` : ""}
                  </p>
                </div>
              </div>
              {featuredPick && (
                <div className="hidden shrink-0 text-right sm:block">
                  <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-muted-foreground">
                    Today&apos;s favourite
                  </p>
                  <p className="mt-0.5 max-w-[200px] truncate text-[15px] font-extrabold text-primary">
                    {featuredPick.product.name} · {Math.round(featuredPick.price).toLocaleString()} RWF
                  </p>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
};

export default HeroSection;
