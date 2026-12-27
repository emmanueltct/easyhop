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
        className="group flex h-full flex-col overflow-hidden rounded-[22px] border border-border/70 bg-card shadow-soft transition-all duration-300 hover:-translate-y-1 hover:border-primary/25 hover:shadow-lift sm:rounded-[26px]"
      >
        <div className="relative h-36 overflow-hidden sm:h-52">
          {market.image_url ? (
            <img
              src={market.image_url}
              alt={market.name}
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-accent via-brand-surface to-secondary/15">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-card/85 text-primary shadow-soft backdrop-blur sm:h-14 sm:w-14">
                <Store className="h-5 w-5 sm:h-6 sm:w-6" aria-hidden="true" />
              </span>
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-brand-ink/65 via-brand-ink/5 to-transparent" aria-hidden="true" />
          <span className="absolute bottom-2.5 left-2.5 z-10 inline-flex max-w-[88%] items-center gap-1 rounded-full bg-background/92 px-2.5 py-1 text-[10.5px] font-semibold text-foreground shadow-soft backdrop-blur sm:bottom-3 sm:left-3 sm:gap-1.5 sm:px-3 sm:py-1.5 sm:text-[11.5px]">
            <MapPin className="h-3 w-3 shrink-0 text-primary sm:h-3.5 sm:w-3.5" aria-hidden="true" />
            <span className="truncate">{locationLabel}</span>
          </span>
        </div>

        <div className="flex flex-1 flex-col p-3.5 sm:p-5">
          <div className="flex items-start justify-between gap-2.5 sm:gap-3">
            <h3 className="text-[16px] font-extrabold leading-tight tracking-tight text-card-foreground sm:text-[19px]">
              {market.name}
            </h3>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent text-primary transition-colors duration-200 group-hover:bg-primary group-hover:text-primary-foreground sm:h-9 sm:w-9">
              <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-1 line-clamp-2 text-[12.5px] leading-snug text-muted-foreground sm:mt-1.5 sm:text-sm sm:leading-relaxed">
            {market.description || "Fresh produce and everyday essentials from local vendors."}
          </p>

          {(productCount !== undefined || sellerCount !== undefined) && (
            <div className="mt-auto flex flex-wrap items-center gap-1.5 border-t border-border/60 pt-3 text-[10.5px] font-semibold text-muted-foreground sm:mt-4 sm:gap-2 sm:pt-3.5 sm:text-[11px]">
              {productCount !== undefined && (
                <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-1 sm:gap-1.5 sm:px-2.5 sm:py-1.5">
                  <Package className="h-3 w-3 text-primary sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                  {productCount} product{productCount === 1 ? "" : "s"}
                </span>
              )}
              {sellerCount !== undefined && (
                <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-1 sm:gap-1.5 sm:px-2.5 sm:py-1.5">
                  <Store className="h-3 w-3 text-primary sm:h-3.5 sm:w-3.5" aria-hidden="true" />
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
