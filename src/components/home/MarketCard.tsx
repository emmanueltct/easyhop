import { motion } from "framer-motion";
import { ArrowRight, MapPin, Store, Package } from "lucide-react";
import { Link } from "react-router-dom";
import type { DbMarket } from "@/hooks/useMarkets";

interface MarketCardProps {
  market: DbMarket;
  index: number;
  productCount?: number;
  sellerCount?: number;
}

const MarketCard = ({ market, index, productCount, sellerCount }: MarketCardProps) => {
  const locationLabel = market.nearest_street || market.address || market.name;
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.45, delay: Math.min(index * 0.07, 0.35) }}
      className="h-full"
    >
      <Link
        to={`/markets/${market.id}`}
        className="group flex h-full flex-col overflow-hidden rounded-[26px] border border-border/70 bg-card shadow-soft transition-all duration-300 hover:-translate-y-1 hover:border-primary/25 hover:shadow-lift"
      >
        <div className="relative h-44 overflow-hidden sm:h-52">
          {market.image_url ? (
            <img
              src={market.image_url}
              alt={market.name}
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-accent">
              <Store className="h-12 w-12 text-primary/50" aria-hidden="true" />
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-brand-ink/70 via-brand-ink/5 to-transparent" aria-hidden="true" />
          <span className="absolute bottom-3 left-3 z-10 inline-flex max-w-[88%] items-center gap-1.5 rounded-full bg-background/92 px-3 py-1.5 text-[11.5px] font-semibold text-foreground shadow-soft backdrop-blur">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
            <span className="truncate">{locationLabel}</span>
          </span>
        </div>

        <div className="flex flex-1 flex-col p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <h3 className="text-lg font-extrabold tracking-tight text-card-foreground sm:text-[19px]">
              {market.name}
            </h3>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent text-primary transition-colors duration-200 group-hover:bg-primary group-hover:text-primary-foreground">
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-muted-foreground">
            {market.description || "Fresh produce and everyday essentials from local vendors."}
          </p>

          {(productCount !== undefined || sellerCount !== undefined) && (
            <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-border/60 pt-3.5 text-[11px] font-semibold text-muted-foreground sm:mt-4">
              {productCount !== undefined && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1.5">
                  <Package className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  {productCount} product{productCount === 1 ? "" : "s"}
                </span>
              )}
              {sellerCount !== undefined && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1.5">
                  <Store className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  {sellerCount} seller{sellerCount === 1 ? "" : "s"}
                </span>
              )}
            </div>
          )}
        </div>
      </Link>
    </motion.div>
  );
};

export default MarketCard;
