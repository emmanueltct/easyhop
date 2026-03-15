import { motion } from "framer-motion";
import { MapPin, Store, Package } from "lucide-react";
import { Link } from "react-router-dom";
import type { DbMarket } from "@/hooks/useMarkets";

interface MarketCardProps {
  market: DbMarket;
  index: number;
  productCount?: number;
  sellerCount?: number;
}

const MarketCard = ({ market, index, productCount, sellerCount }: MarketCardProps) => (
  <motion.div
    initial={{ opacity: 0, y: 20 }}
    whileInView={{ opacity: 1, y: 0 }}
    viewport={{ once: true }}
    transition={{ duration: 0.5, delay: index * 0.1 }}
  >
    <Link
      to={`/markets/${market.id}`}
      className="group block overflow-hidden rounded-2xl border bg-card shadow-market transition-all hover:shadow-card-hover"
    >
      <div className="relative h-48 overflow-hidden">
        {market.image_url ? (
          <img
            src={market.image_url}
            alt={market.name}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-muted text-6xl">🏪</div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-foreground/60 to-transparent" />
        <div className="absolute bottom-3 left-3 flex items-center gap-1 rounded-full bg-background/90 px-3 py-1 text-xs font-medium">
          <MapPin className="h-3 w-3 text-primary" />
          {market.name}
        </div>
      </div>
      <div className="p-4">
        <h3 className="text-lg font-bold text-card-foreground">{market.name}</h3>
        <p className="mt-1 text-sm text-muted-foreground line-clamp-2">{market.description}</p>
        <div className="mt-3 flex items-center gap-4 text-xs text-muted-foreground">
          {productCount !== undefined && (
            <span className="flex items-center gap-1">
              <Package className="h-3.5 w-3.5 text-primary" />
              {productCount} Products
            </span>
          )}
          {sellerCount !== undefined && (
            <span className="flex items-center gap-1">
              <Store className="h-3.5 w-3.5 text-accent" />
              {sellerCount} Sellers
            </span>
          )}
          {market.address && (
            <span className="flex items-center gap-1 truncate max-w-[150px]">
              <MapPin className="h-3.5 w-3.5 flex-shrink-0" />
              {market.nearest_street || market.address}
            </span>
          )}
        </div>
      </div>
    </Link>
  </motion.div>
);

export default MarketCard;
