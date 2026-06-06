import { useState, useMemo, useEffect } from "react";
import { motion } from "framer-motion";
import { Heart, ShoppingCart, Banknote, Store, Tag, Sparkles } from "lucide-react";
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

const STORAGE_PREFIX = "pc-selection:";

const readSelection = (productId: string): { marketId?: string; variationId?: string } => {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + productId);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
};

const writeSelection = (productId: string, sel: { marketId?: string; variationId?: string }) => {
  try {
    localStorage.setItem(STORAGE_PREFIX + productId, JSON.stringify(sel));
  } catch {
    /* ignore */
  }
};

const ProductCard = ({ product, marketId, index }: ProductCardProps) => {
  const { addToCart } = useCart();
  const { toggleWishlist, isWishlisted } = useWishlist();
  const { getDiscountedPrice } = useDiscounts();
  const { applyCommission } = usePlatformFees();
  const { markets } = useMarkets();

  const persisted = useMemo(() => readSelection(product.id), [product.id]);

  const availableMarketIds = useMemo(
    () =>
      Array.from(
        new Set(
          product.marketPrices.filter((mp) => mp.status === "active").map((mp) => mp.marketId)
        )
      ),
    [product.marketPrices]
  );

  const initialMarket =
    marketId ||
    (persisted.marketId && availableMarketIds.includes(persisted.marketId)
      ? persisted.marketId
      : undefined) ||
    product.marketPrices[0]?.marketId;

  const [selectedMarket, setSelectedMarket] = useState<string | undefined>(initialMarket);

  useEffect(() => {
    setSelectedMarket(initialMarket);
  }, [initialMarket]);

  const pricing = product.marketPrices.find((mp) => mp.marketId === selectedMarket);
  const activeVariations = pricing?.variations || [];

  const lowestVariation = activeVariations.length > 0
    ? activeVariations.reduce((min, v) => v.price < min.price ? v : min, activeVariations[0])
    : null;

  const uniqueVariations = useMemo(() => {
    const seen = new Map<string, typeof activeVariations[number]>();
    for (const v of activeVariations) {
      const key = `${v.quantity} ${v.unit}`;
      const existing = seen.get(key);
      if (!existing || v.price < existing.price) seen.set(key, v);
    }
    return Array.from(seen.values());
  }, [activeVariations]);

  const initialVariationId =
    (persisted.variationId && uniqueVariations.some((v) => v.id === persisted.variationId)
      ? persisted.variationId
      : null) || lowestVariation?.id || null;

  const [selectedVariationId, setSelectedVariationId] = useState<string | null>(initialVariationId);

  useEffect(() => {
    setSelectedVariationId(initialVariationId);
  }, [initialVariationId]);

  const selectedVariation =
    uniqueVariations.find((v) => v.id === selectedVariationId) || lowestVariation;

  // Persist on change
  useEffect(() => {
    if (selectedMarket || selectedVariation?.id) {
      writeSelection(product.id, {
        marketId: selectedMarket,
        variationId: selectedVariation?.id,
      });
    }
  }, [product.id, selectedMarket, selectedVariation?.id]);

  const rawPrice = selectedVariation?.price || 0;
  const displayPrice = applyCommission(rawPrice, selectedMarket);
  const isAvailable = pricing?.status === "active";
  const wishlisted = isWishlisted(product.id);

  const marketCount = availableMarketIds.length;
  const currentMarketName = markets.find((m) => m.id === selectedMarket)?.name;
  const hasMultipleSizes = uniqueVariations.length > 1;
  const hasMultipleMarkets = availableMarketIds.length > 1;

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
        <div className="flex-1 min-w-0 p-3 sm:p-4 flex flex-col gap-2">
          <div className="min-w-0">
            <span className="text-[10px] sm:text-xs font-semibold uppercase tracking-wide text-primary">
              {product.category}
            </span>
            <h3 className="mt-0.5 font-bold text-card-foreground line-clamp-2 leading-tight text-[15px] sm:text-base">
              {product.name}
            </h3>
          </div>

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

        {/* Footer: market + sizes — designed to attract */}
        {(currentMarketName || hasMultipleSizes) && (
          <div className="border-t bg-gradient-to-br from-muted/40 via-background to-primary/5 px-3 py-2.5 sm:px-4 space-y-2">
            {currentMarketName && (
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
                    <Store className="h-3 w-3" />
                  </span>
                  <span className="truncate text-[11px] font-semibold text-foreground">
                    {currentMarketName}
                  </span>
                </div>
                {hasMultipleMarkets && (
                  <span className="shrink-0 rounded-full bg-primary/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-primary">
                    +{marketCount - 1} more
                  </span>
                )}
              </div>
            )}

            {hasMultipleSizes && (
              <div>
                <div className="mb-1 flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider text-muted-foreground">
                  <Tag className="h-2.5 w-2.5" /> Available sizes
                </div>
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
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold transition-all ${
                          active
                            ? "border-primary bg-primary text-primary-foreground shadow-sm scale-105"
                            : "border-border bg-background text-muted-foreground hover:border-primary/50 hover:text-foreground"
                        }`}
                      >
                        {v.quantity} {v.unit}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </Link>
    </motion.div>
  );
};

export default ProductCard;
