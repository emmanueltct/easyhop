import { useState, useMemo, useEffect } from "react";
import { motion } from "framer-motion";
import { Heart, ShoppingBag, Banknote, Store, Tag, Sparkles, MapPin, Check, Navigation, LoaderCircle, Plus, Star } from "lucide-react";
import { useProductRatings } from "@/hooks/useProductRatings";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useCart } from "@/contexts/CartContext";
import { useWishlist } from "@/hooks/useWishlist";
import { useDiscounts } from "@/hooks/useDiscounts";
import { usePlatformFees } from "@/hooks/usePlatformFees";
import { useMarkets } from "@/hooks/useMarkets";
import { useSellerPurchaseLocks } from "@/hooks/useSellerPurchaseLocks";
import type { DbProduct } from "@/hooks/useProducts";
import { usePromotedProducts, PROMO_REASON_LABELS } from "@/hooks/usePromotedProducts";

interface ProductCardProps {
  product: DbProduct;
  marketId?: string;
  index: number;
}

const STORAGE_PREFIX = "pc-selection:";
const GEO_KEY = "pc-user-geo";

const readSelection = (productId: string): { marketId?: string; variationId?: string; auto?: boolean } => {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + productId);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
};

const writeSelection = (productId: string, sel: { marketId?: string; variationId?: string; auto?: boolean }) => {
  try {
    localStorage.setItem(STORAGE_PREFIX + productId, JSON.stringify(sel));
  } catch {
    /* ignore */
  }
};

const readCachedGeo = (): { lat: number; lng: number } | null => {
  try {
    const raw = localStorage.getItem(GEO_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (typeof parsed?.lat === "number" && typeof parsed?.lng === "number") return parsed;
    return null;
  } catch {
    return null;
  }
};

const writeCachedGeo = (geo: { lat: number; lng: number }) => {
  try { localStorage.setItem(GEO_KEY, JSON.stringify(geo)); } catch { /* ignore */ }
};

let geoRequestPromise: Promise<{ lat: number; lng: number } | null> | null = null;
const requestGeo = (): Promise<{ lat: number; lng: number } | null> => {
  const cached = readCachedGeo();
  if (cached) return Promise.resolve(cached);
  if (typeof navigator === "undefined" || !navigator.geolocation) return Promise.resolve(null);
  if (geoRequestPromise) return geoRequestPromise;
  geoRequestPromise = new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const g = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        writeCachedGeo(g);
        resolve(g);
      },
      () => resolve(null),
      { enableHighAccuracy: false, timeout: 6000, maximumAge: 600000 }
    );
  });
  return geoRequestPromise;
};

const haversine = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
};

const ProductCard = ({ product, marketId, index }: ProductCardProps) => {
  const { addToCart, cart, addingVariationIds } = useCart();
  const { toggleWishlist, isWishlisted } = useWishlist();
  const { getDiscountedPrice } = useDiscounts();
  const { applyCommission } = usePlatformFees();
  const { markets } = useMarkets();
  const promoted = usePromotedProducts();
  const promoReason = promoted[product.id];
  const ratings = useProductRatings();
  const rating = ratings[product.id];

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

  // Initial market: explicit prop > persisted manual > persisted auto > first
  const initialMarket =
    marketId ||
    (persisted.marketId && availableMarketIds.includes(persisted.marketId)
      ? persisted.marketId
      : undefined) ||
    product.marketPrices[0]?.marketId;

  const [selectedMarket, setSelectedMarket] = useState<string | undefined>(initialMarket);
  const [manualOverride, setManualOverride] = useState<boolean>(!!persisted.marketId && !persisted.auto);
  const [autoApplied, setAutoApplied] = useState<boolean>(!!persisted.auto);
  const [marketPickerOpen, setMarketPickerOpen] = useState(false);

  useEffect(() => {
    if (!selectedMarket) setSelectedMarket(initialMarket);
  }, [initialMarket, selectedMarket]);

  // Geolocation-based auto-select on first load (only when user hasn't overridden)
  useEffect(() => {
    if (manualOverride || marketId) return;
    if (availableMarketIds.length <= 1) return;
    if (!markets.length) return;
    let cancelled = false;
    requestGeo().then((geo) => {
      if (cancelled || !geo) return;
      const candidates = markets.filter(
        (m) => availableMarketIds.includes(m.id) && typeof m.lat === "number" && typeof m.lng === "number"
      );
      if (!candidates.length) return;
      const nearest = candidates.reduce((best, m) => {
        const d = haversine(geo, { lat: m.lat, lng: m.lng });
        return !best || d < best.d ? { id: m.id, d } : best;
      }, null as { id: string; d: number } | null);
      if (nearest && nearest.id !== selectedMarket) {
        setSelectedMarket(nearest.id);
        setAutoApplied(true);
      } else if (nearest) {
        setAutoApplied(true);
      }
    });
    return () => { cancelled = true; };
  }, [markets, availableMarketIds, manualOverride, marketId, selectedMarket]);

  const pricing = product.marketPrices.find((mp) => mp.marketId === selectedMarket);
  const { messages: sellerLockMessages, loading: sellerLockLoading } = useSellerPurchaseLocks([pricing?.sellerId]);
  const sellerLockMessage = pricing?.sellerId ? sellerLockMessages[pricing.sellerId] : undefined;
  const isSellerLocked = !!sellerLockMessage || sellerLockLoading;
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
    setSelectedVariationId((prev) => {
      if (prev && uniqueVariations.some((v) => v.id === prev)) return prev;
      return lowestVariation?.id || null;
    });
  }, [lowestVariation?.id, uniqueVariations]);

  const selectedVariation =
    uniqueVariations.find((v) => v.id === selectedVariationId) || lowestVariation;

  useEffect(() => {
    if (selectedMarket || selectedVariation?.id) {
      writeSelection(product.id, {
        marketId: selectedMarket,
        variationId: selectedVariation?.id,
        auto: autoApplied && !manualOverride,
      });
    }
  }, [product.id, selectedMarket, selectedVariation?.id, autoApplied, manualOverride]);

  const rawPrice = selectedVariation?.price || 0;
  const displayPrice = applyCommission(rawPrice, selectedMarket, pricing?.sellerId);
  const isClosed = !!pricing?.closed;
  const isAvailable = pricing?.status === "active" && !isClosed && !isSellerLocked;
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
    if (!selectedVariation || !pricing || !selectedMarket || isSellerLocked) return;
    void addToCart({
      productId: product.id,
      productName: product.name,
      variationId: selectedVariation.id,
      marketId: selectedMarket,
      unitPrice: discountInfo.hasDiscount ? discountInfo.finalPrice : displayPrice,
      unit: selectedVariation.unit,
      unitQuantity: selectedVariation.quantity,
    });
  };

  const handlePickMarket = (e: React.MouseEvent, id: string) => {
    e.preventDefault();
    setSelectedMarket(id);
    setManualOverride(true);
    setAutoApplied(false);
    setMarketPickerOpen(false);
  };

  const otherMarkets = markets.filter((m) => availableMarketIds.includes(m.id));

  return (
    <motion.div
      className="h-full"
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.35, delay: Math.min(index * 0.05, 0.3) }}
    >
      <Link
        to={`/products/${product.id}`}
        className={`group flex h-full flex-col overflow-hidden rounded-[22px] border bg-card shadow-soft transition-all duration-300 hover:-translate-y-1 hover:shadow-lift ${
          discountInfo.hasDiscount ? "border-destructive/30" : "border-border/70 hover:border-primary/25"
        }`}
      >
        {/* Image */}
        <div className="relative aspect-[1.08/1] w-full overflow-hidden bg-muted">
          {product.image_url ? (
            <img
              src={product.image_url}
              alt={product.name}
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
              loading="lazy"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-accent/60 text-primary/50">
              <ShoppingBag className="h-10 w-10" aria-hidden="true" />
            </div>
          )}

          {pricing && (!isAvailable || isSellerLocked) && (
            <div className="absolute inset-0 flex items-center justify-center bg-foreground/45 backdrop-blur-[1px]">
              <span className="rounded-full bg-destructive px-2.5 py-1 text-[10px] font-bold text-destructive-foreground shadow-soft">
                {sellerLockMessage ? "Seller unavailable" : sellerLockLoading ? "Checking seller" : isClosed ? "Seller closed" : pricing.status === "sold_out" ? "Sold Out" : "Unavailable"}
              </span>
            </div>
          )}

          {discountInfo.hasDiscount && (
            <div className="absolute left-3 top-3 flex items-center gap-1 rounded-full bg-brand-citrus px-2.5 py-1 text-[11px] font-bold text-brand-ink shadow-soft">
              <Sparkles className="h-3 w-3" /> -{discountInfo.discountPercent}%
            </div>
          )}
          {!discountInfo.hasDiscount && promoReason && (
            <div className="absolute left-3 top-3 flex items-center gap-1 rounded-full bg-primary px-2.5 py-1 text-[11px] font-bold text-primary-foreground shadow-soft">
              <Sparkles className="h-3 w-3" /> {PROMO_REASON_LABELS[promoReason] || "Fresh today"}
            </div>
          )}
          {product.allowAmountRequest && !discountInfo.hasDiscount && !promoReason && (
            <div className="absolute left-3 top-3 flex items-center gap-1 rounded-full bg-primary/95 px-2.5 py-1 text-[11px] font-medium text-primary-foreground shadow-soft">
              <Banknote className="h-3 w-3" /> Pay by amount
            </div>
          )}
          {!discountInfo.hasDiscount && !promoReason && !product.allowAmountRequest && (
            <div className="absolute left-3 top-3 max-w-[55%] truncate rounded-full bg-primary px-2.5 py-1 text-[10px] font-bold text-primary-foreground shadow-soft">
              {product.category}
            </div>
          )}

          {selectedVariation && (
            <span className="absolute bottom-3 left-3 rounded-full bg-background/95 px-2.5 py-1 text-[11px] font-semibold text-foreground shadow-soft backdrop-blur">
              per {selectedVariation.quantity} {selectedVariation.unit}
            </span>
          )}

          <button
            onClick={(e) => { e.preventDefault(); toggleWishlist(product.id); }}
            aria-label={wishlisted ? "Remove from wishlist" : "Add to wishlist"}
            className={`absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full border shadow-soft backdrop-blur transition-all hover:scale-105 ${
              wishlisted
                ? "border-transparent bg-destructive text-destructive-foreground"
                : "border-white/60 bg-card/90 text-foreground/75 hover:text-destructive"
            }`}
          >
            <Heart className={`h-4 w-4 ${wishlisted ? "fill-current" : ""}`} />
          </button>
        </div>

        {/* Info */}
        <div className="flex flex-1 flex-col gap-1.5 p-3.5 sm:p-4">
          <div className="min-w-0">
            <span className="block truncate text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
              {product.category}{currentMarketName ? ` · ${currentMarketName}` : ""}
            </span>
            <h3 className="mt-1 line-clamp-2 text-[15px] font-bold leading-snug text-card-foreground sm:text-[17px]">
              {product.name}
            </h3>
          </div>

          {rating && rating.count > 0 && (
            <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
              <Star className="h-3 w-3 fill-brand-citrus text-brand-citrus" aria-hidden="true" />
              <span className="font-semibold text-foreground">{rating.average.toFixed(1)}</span>
              <span>({rating.count} review{rating.count === 1 ? "" : "s"})</span>
            </div>
          )}

          <div className="mt-auto flex items-center justify-between gap-2 pt-1">
            <div className="min-w-0">
              {displayPrice > 0 && selectedVariation ? (
                discountInfo.hasDiscount ? (
                  <>
                    <div className="text-[19px] font-extrabold leading-none tracking-tight text-foreground sm:text-xl">
                      {discountInfo.finalPrice.toLocaleString()}
                      <span className="ml-1 text-[10px] font-semibold text-muted-foreground">RWF</span>
                    </div>
                    <div className="mt-1 text-[11px] text-muted-foreground line-through">
                      {discountInfo.originalPrice.toLocaleString()} RWF
                    </div>
                  </>
                ) : (
                  <div className="text-[19px] font-extrabold leading-none tracking-tight text-foreground sm:text-xl">
                    {displayPrice.toLocaleString()}
                    <span className="ml-1 text-[10px] font-semibold text-muted-foreground">RWF</span>
                  </div>
                )
              ) : (
                <span className="text-xs text-muted-foreground">No pricing yet</span>
              )}
            </div>

            {isAvailable && selectedVariation && (
              <Button
                size="sm"
                className={`h-10 w-10 shrink-0 rounded-full p-0 shadow-soft ${
                  cart?.items.some(item => item.variation_id === selectedVariation.id)
                    ? "bg-accent text-accent-foreground ring-1 ring-primary/15 hover:bg-accent/80"
                    : "bg-primary text-primary-foreground hover:bg-primary/90"
                }`}
                onClick={handleAddToCart}
                disabled={addingVariationIds.includes(selectedVariation.id)}
                aria-label={addingVariationIds.includes(selectedVariation.id) ? "Adding to cart" : cart?.items.some(item => item.variation_id === selectedVariation.id) ? "Added to cart" : "Add to cart"}
              >
                {addingVariationIds.includes(selectedVariation.id) ? <LoaderCircle className="h-4 w-4 animate-spin" /> : cart?.items.some(item => item.variation_id === selectedVariation.id) ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
              </Button>
            )}
          </div>
        </div>

        {/* Footer: market + sizes (desktop; mobile keeps cards compact and selects on the product page) */}
        {(currentMarketName || hasMultipleSizes) && (
          <div className="hidden space-y-2.5 border-t border-border/60 bg-muted/30 px-3.5 py-3">
            {currentMarketName && (
              <div className="flex items-center justify-between gap-2">
                <Popover open={marketPickerOpen} onOpenChange={setMarketPickerOpen}>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      onClick={(e) => { e.preventDefault(); if (hasMultipleMarkets) setMarketPickerOpen(true); }}
                      className={`flex min-w-0 items-center gap-1.5 rounded-full border border-border/70 bg-card px-2 py-1 shadow-sm transition-colors ${
                        hasMultipleMarkets ? "cursor-pointer hover:border-primary/30 hover:bg-accent" : "cursor-default"
                      }`}
                    >
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm">
                        <Store className="h-2.5 w-2.5" />
                      </span>
                      <span className="truncate text-[11px] font-semibold text-foreground">
                        {currentMarketName}
                      </span>
                      {autoApplied && !manualOverride && (
                        <span title="Auto-selected nearest market" className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full bg-secondary/20 text-primary">
                          <Navigation className="h-2 w-2" />
                        </span>
                      )}
                    </button>
                  </PopoverTrigger>
                  {hasMultipleMarkets && (
                    <PopoverContent
                      className="w-56 p-1"
                      align="start"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="px-2 py-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                        Choose market
                      </div>
                      <div className="max-h-56 overflow-auto">
                        {otherMarkets.map((m) => {
                          const active = m.id === selectedMarket;
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={(e) => handlePickMarket(e, m.id)}
                              className={`flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors ${
                                active ? "bg-primary/10 text-foreground" : "hover:bg-muted text-foreground/80"
                              }`}
                            >
                              <span className="flex items-center gap-1.5 truncate">
                                <MapPin className="h-3 w-3 text-primary shrink-0" />
                                <span className="truncate">{m.name}</span>
                              </span>
                              {active && <Check className="h-3.5 w-3.5 text-primary shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    </PopoverContent>
                  )}
                </Popover>
                {hasMultipleMarkets && (
                  <span className="shrink-0 rounded-full bg-muted px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-muted-foreground">
                    +{marketCount - 1}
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
                        disabled={isSellerLocked}
                        onClick={(e) => {
                          e.preventDefault();
                          setSelectedVariationId(v.id);
                        }}
                        className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-all ${
                          active
                            ? "border-primary bg-primary text-primary-foreground shadow-sm"
                          : "border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground"} ${
                          isSellerLocked ? "cursor-not-allowed opacity-50" : ""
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
