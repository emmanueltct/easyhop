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
  const rawPrice = lowestVariation?.price || 0;
  const lowestPrice = applyCommission(rawPrice, selectedMarket);
  const isAvailable = pricing?.status === "active";
  const wishlisted = isWishlisted(product.id);

  const availableMarketIds = Array.from(
    new Set(product.marketPrices.filter((mp) => mp.status === "active").map((mp) => mp.marketId))
  );
  const marketCount = availableMarketIds.length;
  const currentMarketName = markets.find((m) => m.id === selectedMarket)?.name;

  const unitOptions = Array.from(
    new Set(
      product.marketPrices
        .filter((mp) => mp.status === "active")
        .flatMap((mp) => mp.variations.map((v) => `${v.quantity} ${v.unit}`))
    )
  );
  const hasMultipleUnits = unitOptions.length > 1;

  const discountInfo = pricing?.listingId
    ? getDiscountedPrice(pricing.listingId, lowestPrice)
    : { finalPrice: lowestPrice, hasDiscount: false, discountPercent: 0, originalPrice: lowestPrice };

  const handleAddToCart = (e: React.MouseEvent) => {
    e.preventDefault();
    if (!lowestVariation || !pricing || !selectedMarket) return;
    addToCart({
      productId: product.id,
      productName: product.name,
      variationId: lowestVariation.id,
      marketId: selectedMarket,
      unitPrice: discountInfo.hasDiscount ? discountInfo.finalPrice : lowestPrice,
      unit: lowestVariation.unit,
      unitQuantity: lowestVariation.quantity,
    });
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.35, delay: Math.min(index * 0.05, 0.3) }}
    >
      {/* Mobile: horizontal list row (Glovo/Yango style) */}
      <Link
        to={`/products/${product.id}`}
        className="sm:hidden flex items-center gap-3 py-3 border-b last:border-b-0 bg-card"
      >
        {/* Image */}
        <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-muted relative">
          {product.image_url ? (
            <img
              src={product.image_url}
              alt={product.name}
              className="h-full w-full object-cover"
              loading="lazy"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-2xl">🛒</div>
          )}
          {pricing && !isAvailable && (
            <div className="absolute inset-0 flex items-center justify-center bg-foreground/50">
              <span className="text-[9px] font-bold text-destructive-foreground">Out</span>
            </div>
          )}
        </div>

        {/* Middle */}
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-foreground text-[15px] leading-tight line-clamp-1">
            {product.name}
          </p>
          {activeVariations.length > 0 && (
            <p className="mt-0.5 text-xs text-muted-foreground line-clamp-1">
              {product.name}-{lowestPrice.toLocaleString()}/{activeVariations[0].unit}
            </p>
          )}
          <p className="mt-1 text-sm font-bold text-foreground">
            {lowestPrice > 0 ? (
              <>
                RWF {(discountInfo.hasDiscount ? discountInfo.finalPrice : lowestPrice).toLocaleString()}
                {discountInfo.hasDiscount && (
                  <span className="ml-1.5 text-[11px] font-medium text-muted-foreground line-through">
                    {discountInfo.originalPrice.toLocaleString()}
                  </span>
                )}
              </>
            ) : (
              <span className="text-xs font-normal text-muted-foreground">No pricing yet</span>
            )}
          </p>
        </div>

        {/* Right add button */}
        {isAvailable && lowestVariation && (
          <button
            onClick={handleAddToCart}
            aria-label="Add to cart"
            className="flex h-9 w-9 items-center justify-center rounded-lg border bg-background hover:bg-muted shrink-0"
          >
            <ShoppingCart className="h-4 w-4" />
          </button>
        )}
      </Link>

      {/* Tablet/Desktop: original vertical card */}
      <Link
        to={`/products/${product.id}`}
        className={`hidden sm:block group overflow-hidden rounded-2xl border bg-card shadow-market transition-all hover:shadow-card-hover hover:-translate-y-0.5 ${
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

            {(currentMarketName || marketCount > 1 || hasMultipleUnits) && (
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
                  In {marketCount} markets
                </span>
              )}
              {hasMultipleUnits && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/95 px-2 py-0.5 text-[10px] font-bold text-white shadow">
                  <Tag className="h-3 w-3" /> More sizes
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

            <div className="flex items-end justify-between gap-2">
              <div className="min-w-0">
                {lowestPrice > 0 ? (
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
                        {lowestPrice.toLocaleString()}
                        <span className="ml-1 text-[10px] font-semibold text-muted-foreground">RWF</span>
                      </div>
                    )}
                    {activeVariations.length > 0 && (
                      <div className="text-[11px] text-muted-foreground mt-0.5">
                        per {activeVariations[0].quantity} {activeVariations[0].unit}
                        {marketCount > 1 && <span className="text-primary"> · from</span>}
                      </div>
                    )}
                  </>
                ) : (
                  <span className="text-xs text-muted-foreground">No pricing yet</span>
                )}
              </div>

              {isAvailable && lowestVariation && (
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
