import { motion } from "framer-motion";
import { Heart, ShoppingCart, Banknote, Store, Package } from "lucide-react";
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
  // Apply embedded commission to the displayed price
  const rawPrice = lowestVariation?.price || 0;
  const lowestPrice = applyCommission(rawPrice, selectedMarket);
  const isAvailable = pricing?.status === "active";
  const wishlisted = isWishlisted(product.id);

  // Count distinct markets where product is available (active listings)
  const availableMarketIds = Array.from(
    new Set(product.marketPrices.filter((mp) => mp.status === "active").map((mp) => mp.marketId))
  );
  const marketCount = availableMarketIds.length;
  const currentMarketName = markets.find((m) => m.id === selectedMarket)?.name;

  // Count distinct unit options across all active listings of this product
  const unitOptions = Array.from(
    new Set(
      product.marketPrices
        .filter((mp) => mp.status === "active")
        .flatMap((mp) => mp.variations.map((v) => `${v.quantity} ${v.unit}`))
    )
  );
  const hasMultipleUnits = unitOptions.length > 1;

  // Check discount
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
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.4, delay: index * 0.08 }}
    >
      <div className={`group overflow-hidden rounded-2xl border shadow-market transition-all hover:shadow-card-hover min-w-0 ${discountInfo.hasDiscount ? "bg-destructive/5 border-destructive/20" : "bg-card"}`}>
        <Link to={`/products/${product.id}`} className="relative block aspect-[4/3] overflow-hidden bg-muted">
          {product.image_url ? (
            <img src={product.image_url} alt={product.name} className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full items-center justify-center text-7xl">🛒</div>
          )}
          {pricing && !isAvailable && (
            <div className="absolute inset-0 flex items-center justify-center bg-foreground/50">
              <span className="rounded-full bg-destructive px-3 py-1 text-xs font-bold text-destructive-foreground">
                {pricing.status === "sold_out" ? "Sold Out" : "Unavailable"}
              </span>
            </div>
          )}
          {discountInfo.hasDiscount && (
            <div className="absolute left-2 top-2 rounded-full bg-destructive px-2 py-0.5 text-[10px] font-bold text-destructive-foreground">
              -{discountInfo.discountPercent}%
            </div>
          )}
          {product.allowAmountRequest && !discountInfo.hasDiscount && (
            <div className="absolute left-2 top-2 flex items-center gap-1 rounded-full bg-primary/90 px-2 py-0.5 text-[10px] font-medium text-primary-foreground">
              <Banknote className="h-3 w-3" /> By Amount
            </div>
          )}
          <button
            onClick={(e) => { e.preventDefault(); toggleWishlist(product.id); }}
            className={`absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full transition-all ${
              wishlisted
                ? "bg-destructive/90 text-destructive-foreground"
                : "bg-background/80 text-muted-foreground opacity-0 group-hover:opacity-100 hover:text-destructive"
            }`}
          >
            <Heart className={`h-4 w-4 ${wishlisted ? "fill-current" : ""}`} />
          </button>
        </Link>

        <div className="p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="text-xs font-medium text-primary">{product.category}</span>
              <h3 className="mt-0.5 font-bold text-card-foreground">{product.name}</h3>
            </div>
          </div>

          {/* Seller name hidden — only admins can see seller on product detail page */}

          {(currentMarketName || marketCount > 1 || hasMultipleUnits) && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {currentMarketName && (
                <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground max-w-full truncate">
                  <Store className="h-3 w-3 shrink-0" />
                  <span className="truncate">{currentMarketName}</span>
                </span>
              )}
              {marketCount > 1 && (
                <Link
                  to={`/products/${product.id}`}
                  className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary hover:bg-primary/20 transition-colors"
                  title="Available in multiple markets at different prices"
                >
                  <Store className="h-3 w-3" />
                  Available in {marketCount} markets
                </Link>
              )}
              {hasMultipleUnits && (
                <Link
                  to={`/products/${product.id}`}
                  className="inline-flex items-center gap-1 rounded-full bg-accent/40 px-2 py-0.5 text-[10px] font-medium text-foreground/80 hover:bg-accent/60 transition-colors"
                  title="Other unit/pack options available"
                >
                  <Package className="h-3 w-3" />
                  {unitOptions.length} unit options
                </Link>
              )}
            </div>
          )}

          <div className="mt-3 flex items-center justify-between">
            <div>
              {lowestPrice > 0 ? (
                <>
                  {discountInfo.hasDiscount ? (
                    <div className="flex items-center gap-2">
                      <span className="text-lg font-extrabold text-foreground">{discountInfo.finalPrice.toLocaleString()} RWF</span>
                      <span className="text-sm text-muted-foreground line-through">{discountInfo.originalPrice.toLocaleString()}</span>
                    </div>
                  ) : (
                    <span className="text-lg font-extrabold text-foreground">{lowestPrice.toLocaleString()} RWF</span>
                  )}
                  {activeVariations.length > 0 && (
                    <span className="ml-1 text-xs text-muted-foreground">
                      / {activeVariations[0].quantity} {activeVariations[0].unit}
                    </span>
                  )}
                </>
              ) : (
                <span className="text-sm text-muted-foreground">No pricing</span>
              )}
            </div>
            {isAvailable && lowestVariation && (
              <Button size="sm" className="rounded-xl h-9 w-9 p-0" onClick={handleAddToCart}>
                <ShoppingCart className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>
      </div>
    </motion.div>
  );
};

export default ProductCard;
