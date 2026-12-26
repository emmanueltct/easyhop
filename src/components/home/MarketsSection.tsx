import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { useMarkets } from "@/hooks/useMarkets";
import MarketCard from "./MarketCard";
import { useAutoSlide } from "@/hooks/useAutoSlide";

const MarketsSection = () => {
  const { markets, loading } = useMarkets();
  const mobileMarkets = markets.slice(0, 6);
  const scrollRef = useAutoSlide(mobileMarkets.length, 1500);

  return (
    <section className="bg-muted/50 py-12">
      <div className="container">
        <div className="mb-8 flex items-end justify-between">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
          >
            <h2 className="text-2xl font-bold text-foreground md:text-3xl">Explore Markets</h2>
            <p className="mt-1 text-muted-foreground">Choose your nearest market for the freshest deals</p>
          </motion.div>
          <Link
            to="/markets"
            className="hidden items-center gap-1 text-sm font-semibold text-primary transition-colors hover:text-primary/80 sm:flex"
          >
            View All <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {loading ? (
          <div className="py-12 text-center text-muted-foreground">Loading markets...</div>
        ) : markets.length === 0 ? (
          <div className="py-12 text-center text-muted-foreground">No markets available yet.</div>
        ) : (
          <>
            {/* Mobile: horizontal scroll with auto-slide + manual scroll */}
            <div
              ref={scrollRef}
              className="flex gap-4 overflow-x-auto snap-x snap-mandatory scrollbar-hide pb-2 sm:hidden"
              style={{ WebkitOverflowScrolling: "touch" }}
            >
              {[...mobileMarkets, ...mobileMarkets].map((market, i) => (
                <div key={`${market.id}-${i < mobileMarkets.length ? "original" : "loop"}`} className="snap-start shrink-0 w-[280px]">
                  <MarketCard market={market} index={i} />
                </div>
              ))}
            </div>

            {/* Desktop: grid */}
            <div className="hidden sm:grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {markets.slice(0, 6).map((market, i) => (
                <MarketCard key={market.id} market={market} index={i} />
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
};

export default MarketsSection;
