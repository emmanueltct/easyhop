import { useState, useMemo, useEffect } from "react";
import { motion } from "framer-motion";
import { Heart, ShoppingCart, Banknote, Store, Tag, Sparkles, Layers } from "lucide-react";

const CARD_SELECTION_KEY = "productCardSelections:v1";

type StoredSelection = { marketId?: string; variationId?: string };

const readSelections = (): Record<string, StoredSelection> => {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(sessionStorage.getItem(CARD_SELECTION_KEY) || "{}");
  } catch {
    return {};
  }
};

const writeSelection = (productId: string, patch: StoredSelection) => {
  if (typeof window === "undefined") return;
  try {
    const all = readSelections();
    all[productId] = { ...all[productId], ...patch };
    sessionStorage.setItem(CARD_SELECTION_KEY, JSON.stringify(all));
  } catch {
    /* ignore */
  }
};
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useCart } from "@/contexts/CartContext";
import { useWishlist } from "@/hooks/useWishlist";
import { useDiscounts } from "@/hooks/useDiscounts";
import { usePlatformFees } from "@/hooks/usePlatformFees";
import { useMarkets } from "@/hooks/useMarkets";
import type { DbProduct } from "@/hooks/useProducts";

interface ProductCardProps {
  product: DbProduct;
  marketId?: string;
  index: number;
}

const ProductCard = ({ product, marketId, index }: ProductCardProps) => {
  const { addToCart } = useCart();
  const { toggleWishlist, isWishlisted } = useWishlist();
  const { getDiscountedPrice } = useDiscounts();
  const { applyCommission } = usePlatformFees();
  const { markets } = useMarkets();
  const selectedMarket = marketId || product.marketPrices[0]?.marketId;
  const pricing = product.marketPrices.find((mp) => mp.marketId === selectedMarket);
  const activeVariations = pricing?.variations || [];

  const lowestVariation = activeVariations.length > 0
    ? activeVariations.reduce((min, v) => v.price < min.price ? v : min, activeVariations[0])
    : null;

  // Dedupe variations by unit+quantity for the selector
  const uniqueVariations = useMemo(() => {
    const seen = new Map<string, typeof activeVariations[number]>();
    for (const v of activeVariations) {
      const key = `${v.quantity} ${v.unit}`;
      const existing = seen.get(key);
      if (!existing || v.price < existing.price) seen.set(key, v);
    }
    return Array.from(seen.values());
  }, [activeVariations]);

  const [selectedVariationId, setSelectedVariationId] = useState<string | null>(
    lowestVariation?.id ?? null
  );

  useEffect(() => {
    setSelectedVariationId(lowestVariation?.id ?? null);
  }, [lowestVariation?.id]);

  const selectedVariation =
    uniqueVariations.find((v) => v.id === selectedVariationId) || lowestVariation;

  const rawPrice = selectedVariation?.price || 0;
  const displayPrice = applyCommission(rawPrice, selectedMarket);
  const isAvailable = pricing?.status === "active";
  const wishlisted = isWishlisted(product.id);

  const availableMarketIds = Array.from(
    new Set(product.marketPrices.filter((mp) => mp.status === "active").map((mp) => mp.marketId))
  );
  const marketCount = availableMarketIds.length;
  const currentMarketName = markets.find((m) => m.id === selectedMarket)?.name;
  const hasMultipleSizes = uniqueVariations.length > 1;

  const discountInfo = pricing?.listingId
    ? getDiscountedPrice(pricing.listingId, displayPrice)
    : { finalPrice: displayPrice, hasDiscount: false, discountPercent: 0, originalPrice: displayPrice };

  const handleAddToCart = (e: React.MouseEvent) => {
    e.preventDefault();
    if (!selectedVariation || !pricing || !selectedMarket) return;
    addToCart({
      productId: product.id,
      productName: product.name,
      variationId: selectedVariation.id,
      marketId: selectedMarket,
      unitPrice: discountInfo.hasDiscount ? discountInfo.finalPrice : displayPrice,
      unit: selectedVariation.unit,
      unitQuantity: selectedVariation.quantity,
    });
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.35, delay: Math.min(index * 0.05, 0.3) }}
    >
      <Link
        to={`/products/${product.id}`}
        className={`group block overflow-hidden rounded-2xl border bg-card shadow-market transition-all hover:shadow-card-hover hover:-translate-y-0.5 ${
          discountInfo.hasDiscount ? "border-destructive/30" : ""
        }`}
      >
        <div className="block">
          {/* Image */}
          <div className="relative w-full aspect-[4/3] overflow-hidden bg-muted">
            {product.image_url ? (
              <img
                src={product.image_url}
                alt={product.name}
                className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                loading="lazy"
              />
            ) : (
              <div className="flex h-full items-center justify-center text-5xl">🛒</div>
            )}

            {(currentMarketName || marketCount > 1 || hasMultipleSizes) && (
              <div className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-black/45 to-transparent" />
            )}

            {pricing && !isAvailable && (
              <div className="absolute inset-0 flex items-center justify-center bg-foreground/50">
                <span className="rounded-full bg-destructive px-2.5 py-1 text-[10px] font-bold text-destructive-foreground">
                  {pricing.status === "sold_out" ? "Sold Out" : "Unavailable"}
                </span>
              </div>
            )}

            {discountInfo.hasDiscount && (
              <div className="absolute left-2 top-2 flex items-center gap-1 rounded-full bg-destructive px-2 py-0.5 text-[10px] font-bold text-destructive-foreground shadow">
                <Sparkles className="h-3 w-3" /> {discountInfo.discountPercent}% OFF
              </div>
            )}
            {product.allowAmountRequest && !discountInfo.hasDiscount && (
              <div className="absolute left-2 top-2 flex items-center gap-1 rounded-full bg-primary/95 px-2 py-0.5 text-[10px] font-medium text-primary-foreground shadow">
                <Banknote className="h-3 w-3" /> Pay by amount
              </div>
            )}

            <div className="absolute left-2 right-12 top-9 flex flex-wrap gap-1">
              {currentMarketName && (
                <span className="inline-flex items-center gap-1 rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm max-w-[60%] truncate">
                  <Store className="h-3 w-3 shrink-0" />
                  <span className="truncate">{currentMarketName}</span>
                </span>
              )}
              {marketCount > 1 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-primary/90 px-2 py-0.5 text-[10px] font-bold text-primary-foreground shadow">
                  Also in {marketCount - 1}+ market{marketCount - 1 > 1 ? "s" : ""}
                </span>
              )}
              {hasMultipleSizes && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/95 px-2 py-0.5 text-[10px] font-bold text-white shadow">
                  <Tag className="h-3 w-3" /> {uniqueVariations.length} sizes
                </span>
              )}
            </div>

            <button
              onClick={(e) => { e.preventDefault(); toggleWishlist(product.id); }}
              aria-label={wishlisted ? "Remove from wishlist" : "Add to wishlist"}
              className={`absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full backdrop-blur transition-all ${
                wishlisted
                  ? "bg-destructive text-destructive-foreground shadow"
                  : "bg-background/80 text-muted-foreground hover:text-destructive"
              }`}
            >
              <Heart className={`h-4 w-4 ${wishlisted ? "fill-current" : ""}`} />
            </button>
          </div>

          {/* Info */}
          <div className="flex-1 min-w-0 p-3 sm:p-4 flex flex-col justify-between gap-2">
            <div className="min-w-0">
              <span className="text-[10px] sm:text-xs font-semibold uppercase tracking-wide text-primary">
                {product.category}
              </span>
              <h3 className="mt-0.5 font-bold text-card-foreground line-clamp-2 leading-tight text-[15px] sm:text-base">
                {product.name}
              </h3>
            </div>

            {hasMultipleSizes && (
              <div className="flex flex-wrap gap-1">
                {uniqueVariations.map((v) => {
                  const active = v.id === (selectedVariation?.id ?? null);
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        setSelectedVariationId(v.id);
                      }}
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold transition ${
                        active
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-muted text-muted-foreground hover:border-primary/40"
                      }`}
                    >
                      {v.quantity} {v.unit}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex items-end justify-between gap-2">
              <div className="min-w-0">
                {displayPrice > 0 && selectedVariation ? (
                  <>
                    {discountInfo.hasDiscount ? (
                      <>
                        <div className="text-base sm:text-lg font-extrabold text-foreground leading-none">
                          {discountInfo.finalPrice.toLocaleString()}
                          <span className="ml-1 text-[10px] font-semibold text-muted-foreground">RWF</span>
                        </div>
                        <div className="text-[11px] text-muted-foreground line-through">
                          {discountInfo.originalPrice.toLocaleString()} RWF
                        </div>
                      </>
                    ) : (
                      <div className="text-base sm:text-lg font-extrabold text-foreground leading-none">
                        {displayPrice.toLocaleString()}
                        <span className="ml-1 text-[10px] font-semibold text-muted-foreground">RWF</span>
                      </div>
                    )}
                    <div className="text-[11px] text-muted-foreground mt-0.5">
                      per {selectedVariation.quantity} {selectedVariation.unit}
                    </div>
                  </>
                ) : (
                  <span className="text-xs text-muted-foreground">No pricing yet</span>
                )}
              </div>

              {isAvailable && selectedVariation && (
                <Button
                  size="sm"
                  className="rounded-xl h-9 w-9 p-0 shrink-0 shadow"
                  onClick={handleAddToCart}
                  aria-label="Add to cart"
                >
                  <ShoppingCart className="h-4 w-4" />
                </Button>
              )}
            </div>
          </div>
        </div>
      </Link>
    </motion.div>
  );
};

export default ProductCard;
