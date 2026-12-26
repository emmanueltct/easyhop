import { useMemo } from "react";
import { Store } from "lucide-react";
import { useMarkets } from "@/hooks/useMarkets";
import { useProducts } from "@/hooks/useProducts";
import MarketCard from "./MarketCard";
import { useAutoSlide } from "@/hooks/useAutoSlide";
import SectionHeading from "@/components/shared/SectionHeading";

const MarketsSection = () => {
  const { markets, loading } = useMarkets();
  const { products } = useProducts();
  const mobileMarkets = markets.slice(0, 6);
  const scrollRef = useAutoSlide(mobileMarkets.length, 1500);

  const marketCounts = useMemo(() => {
    const counts: Record<string, { products: Set<string>; sellers: Set<string> }> = {};
    for (const product of products) {
      for (const listing of product.marketPrices) {
        if (!counts[listing.marketId]) {
          counts[listing.marketId] = { products: new Set(), sellers: new Set() };
        }
        counts[listing.marketId].products.add(product.id);
        counts[listing.marketId].sellers.add(listing.sellerId);
      }
    }
    return counts;
  }, [products]);

  return (
    <section className="border-y border-border/70 bg-brand-surface py-10 sm:py-14">
      <div className="container">
        <SectionHeading
          kicker="Shop near you"
          title="Explore local markets"
          subtitle="Choose your nearest market for the freshest deals from trusted vendors."
          actionLabel="View all markets"
          actionTo="/markets"
        />

        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
            {Array.from({ length: 3 }).map((_, index) => (
              <div key={index} className="overflow-hidden rounded-3xl border border-border/70 bg-card shadow-soft">
                <div className="h-44 animate-pulse bg-muted sm:h-48" />
                <div className="space-y-2.5 p-5">
                  <div className="h-5 w-1/2 animate-pulse rounded-full bg-muted" />
                  <div className="h-3.5 w-full animate-pulse rounded-full bg-muted" />
                  <div className="h-3.5 w-2/3 animate-pulse rounded-full bg-muted" />
                </div>
              </div>
            ))}
          </div>
        ) : markets.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-border bg-card/70 px-6 py-14 text-center">
            <span className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-accent text-primary">
              <Store className="h-6 w-6" aria-hidden="true" />
            </span>
            <p className="text-sm font-medium text-muted-foreground">No markets available yet.</p>
          </div>
        ) : (
          <>
            {/* Mobile: horizontal scroll with auto-slide + manual scroll */}
            <div
              ref={scrollRef}
              className="flex gap-4 overflow-x-auto snap-x snap-mandatory scrollbar-hide pb-2 sm:hidden"
              style={{ WebkitOverflowScrolling: "touch" }}
            >
              {[...mobileMarkets, ...mobileMarkets].map((market, i) => (
                <div key={`${market.id}-${i < mobileMarkets.length ? "original" : "loop"}`} className="w-[82%] max-w-[300px] shrink-0 snap-start">
                  <MarketCard
                    market={market}
                    index={i}
                    productCount={marketCounts[market.id]?.products.size}
                    sellerCount={marketCounts[market.id]?.sellers.size}
                  />
                </div>
              ))}
            </div>

            {/* Desktop: grid */}
            <div className="hidden sm:grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {markets.slice(0, 6).map((market, i) => (
                <MarketCard
                  key={market.id}
                  market={market}
                  index={i}
                  productCount={marketCounts[market.id]?.products.size}
                  sellerCount={marketCounts[market.id]?.sellers.size}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
};

export default MarketsSection;
