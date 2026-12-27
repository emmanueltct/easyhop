import { Link, useNavigate, useParams } from "react-router-dom";
import Header from "@/components/layout/Header";
import InstallAppButton from "@/components/layout/InstallAppButton";
import Footer from "@/components/layout/Footer";
import Seo from "@/components/seo/Seo";
import SectionHeading from "@/components/shared/SectionHeading";
import EmptyState from "@/components/shared/EmptyState";
import { useProduct } from "@/hooks/useProducts";
import { usePlatformFees } from "@/hooks/usePlatformFees";
import { useDiscounts } from "@/hooks/useDiscounts";
import { useMarkets } from "@/hooks/useMarkets";
import { motion } from "framer-motion";
import { Star, Heart, ShoppingCart, MapPin, Minus, Plus, Banknote, User, Share2, LoaderCircle, Check, Truck, ShieldCheck, PackageSearch, ArrowLeft, Sun, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useCart } from "@/contexts/CartContext";
import { useWishlist } from "@/hooks/useWishlist";
import { useState } from "react";
import { useAutoSlide } from "@/hooks/useAutoSlide";
import { toast } from "sonner";
import ProductReviews from "@/components/product/ProductReviews";
import RecommendedProducts from "@/components/product/RecommendedProducts";
import { useAuth } from "@/contexts/AuthContext";
import { useSellerPurchaseLocks } from "@/hooks/useSellerPurchaseLocks";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";

const ProductDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { product, loading } = useProduct(id);
  const { markets } = useMarkets();
  const { addToCart, cart, addingVariationIds } = useCart();
  const { toggleWishlist, isWishlisted } = useWishlist();
  const { applyCommission, fees, getCommissionAmount } = usePlatformFees();
  const { getDiscountedPrice } = useDiscounts();
  const { role } = useAuth();
  const isAdmin = role === "admin";
  const { messages: sellerLockMessages, loading: sellerLocksLoading } = useSellerPurchaseLocks(
    product?.marketPrices.map(mp => mp.sellerId) || []
  );
  const [selectedMarket, setSelectedMarket] = useState("");
  const [selectedListingId, setSelectedListingId] = useState("");
  const [lightbox, setLightbox] = useState<{ src: string; alt: string } | null>(null);
  const [selectedVariation, setSelectedVariation] = useState(0);
  const [optionDetail, setOptionDetail] = useState<{ listingId: string; variationId: string } | null>(null);
  const compareRef = useAutoSlide(product?.marketPrices.length ?? 0, 3500, 4000);
  const [quantity, setQuantity] = useState(1);
  const [amountMode, setAmountMode] = useState(false);
  const [amountValue, setAmountValue] = useState("");
  const [activeImage, setActiveImage] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<"description" | "storage" | "reviews" | "delivery">("description");

  // Set default market and listing when product loads
  if (product && !selectedMarket && product.marketPrices.length > 0) {
    const first = product.marketPrices[0];
    setTimeout(() => {
      setSelectedMarket(first.marketId);
      setSelectedListingId(first.listingId);
    }, 0);
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-background pb-20 md:pb-0">
        <Header />
        <main className="container py-8" aria-hidden="true">
          <div className="grid gap-6 md:grid-cols-2 lg:gap-10">
            <div className="aspect-square animate-pulse rounded-3xl bg-muted" />
            <div className="space-y-4 py-2">
              <div className="h-6 w-24 animate-pulse rounded-full bg-muted" />
              <div className="h-10 w-3/4 animate-pulse rounded-xl bg-muted" />
              <div className="h-4 w-full animate-pulse rounded-full bg-muted" />
              <div className="h-4 w-2/3 animate-pulse rounded-full bg-muted" />
              <div className="h-36 w-full animate-pulse rounded-2xl bg-muted" />
            </div>
          </div>
          <p className="sr-only">Loading product…</p>
        </main>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="min-h-screen bg-background pb-20 md:pb-0">
        <Header />
        <main className="container py-10">
          <EmptyState
            icon={PackageSearch}
            title="Product not found"
            description="This product may no longer be available. Explore more fresh picks from local markets."
            action={
              <Button asChild className="rounded-xl">
                <Link to="/products">Browse products</Link>
              </Button>
            }
          />
        </main>
        <Footer />
      </div>
    );
  }

  // Get all listings for the selected market (multiple sellers possible)
  const marketListings = product.marketPrices.filter((mp) => mp.marketId === selectedMarket);
  // The selected pricing (specific seller)
  const pricing = marketListings.find((mp) => mp.listingId === selectedListingId) || marketListings[0];
  const sellerLockMessage = pricing?.sellerId ? sellerLockMessages[pricing.sellerId] : undefined;
  const sellerPurchaseLocked = !!pricing && (sellerLocksLoading || !!sellerLockMessage);
  const rawVariation = pricing?.variations[selectedVariation];
  const displayImage = rawVariation?.optionImage || pricing?.sellerImageUrl || product?.image_url || null;
  const commissionPrice = rawVariation ? applyCommission(rawVariation.price, selectedMarket, pricing?.sellerId) : 0;
  const discountInfo = pricing?.listingId && rawVariation
    ? getDiscountedPrice(pricing.listingId, commissionPrice)
    : { finalPrice: commissionPrice, hasDiscount: false, discountPercent: 0, originalPrice: commissionPrice };
  const variation = rawVariation ? { ...rawVariation, price: discountInfo.finalPrice } : null;
  const galleryImages = Array.from(new Set([
    product.image_url,
    ...product.marketPrices.flatMap((mp) => [mp.sellerImageUrl, ...mp.variations.map((v) => v.optionImage)]),
  ].filter((src): src is string => Boolean(src))));
  const mainImage = activeImage || displayImage;
  const isAddingSelectedVariation = !!variation && addingVariationIds.includes(variation.id);
  const selectedVariationInCart = !!variation && !!cart?.items.some(item => item.variation_id === variation.id);
  const market = markets.find((m) => m.id === selectedMarket);

  const handleSelectMarket = (marketId: string) => {
    setSelectedMarket(marketId);
    const listings = product.marketPrices.filter(mp => mp.marketId === marketId);
    setSelectedListingId(listings[0]?.listingId || "");
    setSelectedVariation(0);
    setActiveImage(null);
  };

  const handleSelectSeller = (listingId: string) => {
    setSelectedListingId(listingId);
    setSelectedVariation(0);
    setActiveImage(null);
  };

  const handleAddByAmount = () => {
    if (sellerPurchaseLocked) return;
    const amount = parseFloat(amountValue);
    if (!amount || amount <= 0 || !variation || !pricing || !rawVariation) { toast.error("Enter a valid amount"); return; }
    const min = product.minRequestAmount;
    const max = product.maxRequestAmount;
    if (min != null && amount < min) { toast.error(`Minimum amount is ${min.toLocaleString()} RWF`); return; }
    if (max != null && amount > max) { toast.error(`Maximum amount is ${max.toLocaleString()} RWF`); return; }
    // The amount the buyer types is what the seller earns (net of platform commission).
    // The buyer-facing total includes commission on top.
    const buyerTotal = applyCommission(amount, selectedMarket, pricing?.sellerId);
    const calcQty = Math.max(1, Math.round(amount / rawVariation.price));
    void addToCart({
      productId: product.id,
      productName: `${product.name} (~${amount.toLocaleString()} RWF worth)`,
      variationId: variation.id,
      marketId: selectedMarket,
      unitPrice: Math.round(buyerTotal / calcQty),
      unit: variation.unit,
      unitQuantity: variation.quantity,
      quantity: calcQty,
    });
  };

  // Unique markets
  const uniqueMarketIds = [...new Set(product.marketPrices.map(mp => mp.marketId))];

  return (
    <div className="min-h-screen bg-background">
      <Seo
        title={product.name}
        description={
          (product.description && product.description.trim().length > 0
            ? product.description
            : `${product.name} available on SokoFresh${market?.name ? ` from ${market.name}` : ""}. Order fresh, delivered to your door.`)
        }
        path={`/products/${product.id}`}
        image={product.image_url || undefined}
        imageAlt={product.name}
        type="product"
        extraMeta={[
          { property: "product:category", content: product.category },
          ...(variation
            ? [
                { property: "product:price:amount", content: String(variation.price) },
                { property: "product:price:currency", content: "RWF" },
                {
                  property: "product:availability",
                  content: pricing?.status === "active" && !pricing?.closed ? "in stock" : "out of stock",
                },
              ]
            : []),
        ]}
        jsonLd={{
          "@context": "https://schema.org",
          "@type": "Product",
          name: product.name,
          description: product.description || `${product.name} on SokoFresh`,
          image: product.image_url ? [product.image_url] : undefined,
          category: product.category,
          brand: { "@type": "Brand", name: market?.name || "SokoFresh" },
          offers: variation
            ? {
                "@type": "Offer",
                priceCurrency: "RWF",
                price: variation.price,
                url: `https://sokofresh.rw/products/${product.id}`,
                availability:
                  pricing?.status === "active" && !pricing?.closed
                    ? "https://schema.org/InStock"
                    : "https://schema.org/OutOfStock",
              }
            : undefined,
        }}
      />
      <Header />
      <main className="container min-w-0 overflow-x-clip pb-28 pt-0 sm:pb-28 sm:pt-8 md:pb-8">
        <nav aria-label="Breadcrumb" className="mb-4 hidden flex-wrap items-center gap-1.5 text-xs text-muted-foreground sm:mb-6 sm:text-sm md:flex">
          <Link to="/" className="transition-colors hover:text-primary">Home</Link>
          <span aria-hidden="true">/</span>
          <Link to="/products" className="transition-colors hover:text-primary">Products</Link>
          <span aria-hidden="true">/</span>
          <Link to={`/products?category=${product.categoryId}`} className="transition-colors hover:text-primary">{product.category}</Link>
        </nav>
        <div className="grid min-w-0 gap-7 md:grid-cols-2 lg:grid-cols-[1.05fr_.95fr] lg:gap-10">
          {/* Product image gallery */}
          <div className="min-w-0">
            <motion.div
              className="relative -mx-4 flex h-72 items-center justify-center overflow-hidden bg-muted sm:mx-0 sm:h-[26rem] sm:rounded-3xl sm:border sm:border-border/70 sm:bg-card sm:p-1.5 sm:shadow-soft lg:h-[30rem]"
              initial={{ opacity: 0, x: -16 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.4 }}
            >
              {mainImage ? (
                <img src={mainImage} alt={product.name} className="h-full w-full object-cover sm:rounded-[1.35rem]" />
              ) : (
                <span className="flex h-full w-full items-center justify-center bg-accent/60 text-primary/50 sm:rounded-[1.35rem]">
                  <PackageSearch className="h-14 w-14" aria-hidden="true" />
                </span>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-brand-ink/55 via-transparent to-transparent md:hidden" aria-hidden="true" />
              <button
                type="button"
                onClick={() => navigate(-1)}
                aria-label="Go back"
                className="absolute left-4 top-4 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-background/90 text-foreground shadow-soft backdrop-blur md:hidden"
              >
                <ArrowLeft className="h-5 w-5" aria-hidden="true" />
              </button>
              <div className="absolute right-4 top-4 z-10 md:hidden">
                <InstallAppButton compact />
              </div>
              <button
                type="button"
                onClick={() => toggleWishlist(product.id)}
                aria-label={isWishlisted(product.id) ? "Remove from wishlist" : "Add to wishlist"}
                className="absolute right-16 top-4 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-background/90 text-foreground shadow-soft backdrop-blur md:hidden"
              >
                <Heart className={`h-5 w-5 ${isWishlisted(product.id) ? "fill-destructive text-destructive" : ""}`} />
              </button>
              <span className="absolute bottom-4 left-4 z-10 inline-flex items-center gap-1.5 rounded-full bg-background/90 px-3 py-1.5 text-xs font-bold text-primary shadow-soft backdrop-blur md:hidden">
                <Sun className="h-3.5 w-3.5" aria-hidden="true" /> Fresh picked today
              </span>
            </motion.div>
            {galleryImages.length > 1 && (
              <div className="mt-3 hidden grid-cols-4 gap-2.5 sm:grid">
                {galleryImages.slice(0, 4).map((src, index) => {
                  const active = (mainImage || "") === src;
                  return (
                    <button
                      key={`${src}-${index}`}
                      type="button"
                      onClick={() => setActiveImage(src)}
                      aria-label={`View ${product.name} image ${index + 1}`}
                      aria-pressed={active}
                      className={`aspect-square overflow-hidden rounded-2xl border-2 bg-muted transition-all ${
                        active ? "border-primary shadow-soft" : "border-transparent opacity-85 hover:opacity-100"
                      }`}
                    >
                      <img src={src} alt={`${product.name} ${index + 1}`} className="h-full w-full object-cover" loading="lazy" />
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Product info */}
          <motion.div
            className="relative z-10 -mx-4 -mt-4 min-w-0 rounded-t-[1.75rem] bg-background px-4 pb-1 pt-5 sm:mx-0 sm:mt-0 sm:rounded-none sm:bg-transparent sm:p-0"
            initial={{ opacity: 0, x: 16 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.08, duration: 0.4 }}
          >
            <span className="inline-flex items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-primary">
              <span className="h-1.5 w-1.5 rounded-full bg-secondary" aria-hidden="true" />
              {product.category}
            </span>
            <h1 className="mt-3 break-words text-3xl font-extrabold leading-tight tracking-tight text-foreground sm:text-4xl">{product.name}</h1>
            {isAdmin && <p className="mt-1 text-sm text-muted-foreground">{pricing?.sellerName}</p>}

            <p className="mt-3 break-words text-[15px] leading-relaxed text-muted-foreground">{product.description}</p>

            {/* Market selector */}
            <div className="mt-6">
              <h3 className="mb-2 text-xs font-bold uppercase tracking-[0.14em] text-muted-foreground">Select Market</h3>
              <div className="flex flex-wrap gap-2">
                {uniqueMarketIds.map((marketId) => {
                  const m = markets.find((mk) => mk.id === marketId);
                  return (
                    <button
                      key={marketId}
                      onClick={() => handleSelectMarket(marketId)}
                      className={`flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-semibold transition-all ${
                        selectedMarket === marketId
                          ? "border-primary bg-primary text-primary-foreground shadow-soft"
                          : "border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground"
                      }`}
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      {m?.name || "Unknown Market"}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Seller selector — show when multiple sellers in same market */}
            {marketListings.length > 1 && (
              <div className="mt-4">
                <h3 className="mb-2 text-xs font-bold uppercase tracking-[0.14em] text-muted-foreground">{isAdmin ? "Select Seller" : "Select Option"}</h3>
                <div className="flex flex-wrap gap-2">
                  {marketListings.map((ml, idx) => (
                    <button
                      key={ml.listingId}
                      disabled={sellerLocksLoading || !!sellerLockMessages[ml.sellerId]}
                      onClick={() => handleSelectSeller(ml.listingId)}
                      className={`flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-semibold transition-all ${
                        selectedListingId === ml.listingId
                          ? "border-primary bg-accent text-primary"
                          : "border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground"
                      } ${sellerLocksLoading || sellerLockMessages[ml.sellerId] ? "cursor-not-allowed opacity-50" : ""}`}
                    >
                      <User className="h-3.5 w-3.5" />
                      {isAdmin ? ml.sellerName : `Option ${idx + 1}`}
                      {sellerLockMessages[ml.sellerId] ? (
                        <span className="ml-1 text-[10px] text-destructive">(locked)</span>
                      ) : ml.status !== "active" && (
                        <span className="ml-1 text-[10px] text-destructive">({ml.status})</span>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Variation selector */}
            {pricing && pricing.variations.length > 0 && (
              <div className="mt-6">
                <h3 className="mb-2.5 text-[11px] font-bold uppercase tracking-[0.16em] text-muted-foreground">Choose your size</h3>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {pricing.variations.map((v, i) => {
                    const vCommissionPrice = applyCommission(v.price, selectedMarket, pricing?.sellerId);
                    const vDiscountInfo = pricing.listingId
                      ? getDiscountedPrice(pricing.listingId, vCommissionPrice)
                      : { finalPrice: vCommissionPrice, hasDiscount: false, discountPercent: 0, originalPrice: vCommissionPrice };
                    const optionLocked = sellerLocksLoading || !!sellerLockMessages[pricing.sellerId];
                    return (
                      <button
                        key={v.id}
                        disabled={optionLocked}
                        onClick={() => { setSelectedVariation(i); setActiveImage(null); }}
                        aria-pressed={selectedVariation === i}
                        className={`flex min-w-0 items-stretch gap-2.5 rounded-2xl border p-3 text-left transition-all ${
                          selectedVariation === i
                            ? "border-primary bg-accent shadow-soft ring-1 ring-primary/20"
                            : "border-border bg-card hover:border-primary/40"
                        } ${optionLocked ? "cursor-not-allowed opacity-50" : ""}`}
                      >
                        {v.optionImage && (
                          <img
                            src={v.optionImage}
                            alt={v.optionTitle || `${v.quantity} ${v.unit}`}
                            className="h-11 w-11 shrink-0 rounded-xl object-cover"
                          />
                        )}
                        <span className="flex min-w-0 flex-col justify-center">
                          <span className="truncate text-[13px] font-bold leading-tight text-foreground">
                            {v.optionTitle || `${v.quantity} ${v.unit}`}
                          </span>
                          <span className="mt-0.5 truncate text-[11px] font-medium leading-snug text-muted-foreground">
                            {vDiscountInfo.finalPrice.toLocaleString()} RWF
                            {v.optionTitle ? ` · ${v.quantity} ${v.unit}` : ""}
                            {v.optionDescription ? ` · ${v.optionDescription}` : ""}
                          </span>
                          {vDiscountInfo.hasDiscount && (
                            <span className="mt-0.5 text-[10px] text-muted-foreground line-through">
                              {vDiscountInfo.originalPrice.toLocaleString()} RWF
                            </span>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Amount request mode */}
            {product.allowAmountRequest && pricing?.status === "active" && !pricing?.closed && variation && (
              <div className="mt-4">
                <button
                  disabled={sellerPurchaseLocked}
                  onClick={() => setAmountMode(!amountMode)}
                  className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition-all ${
                    amountMode ? "border-primary bg-accent text-primary" : "border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground"
                  }`}
                >
                  <Banknote className="h-4 w-4" /> Buy by amount (e.g., 200 RWF worth)
                </button>
                {amountMode && (() => {
                  const min = product.minRequestAmount;
                  const max = product.maxRequestAmount;
                  const entered = parseFloat(amountValue) || 0;
                  const commission = entered > 0 ? getCommissionAmount(entered, selectedMarket) : 0;
                  const buyerTotal = entered + commission;
                  return (
                    <div className="mt-2 space-y-2">
                      <div className="flex items-center gap-2">
                        <Input
                          type="number"
                          min={min ?? undefined}
                          max={max ?? undefined}
                          placeholder={`Amount${min != null ? ` (min ${min.toLocaleString()})` : ""}${max != null ? ` (max ${max.toLocaleString()})` : ""}`}
                          value={amountValue}
                          onChange={e => setAmountValue(e.target.value)}
                          className="w-full min-w-0 sm:w-[240px]"
                        />
                        <span className="text-sm text-muted-foreground">RWF</span>
                        <Button size="sm" disabled={sellerPurchaseLocked} onClick={handleAddByAmount}>
                          <ShoppingCart className="mr-1 h-4 w-4" /> Add
                        </Button>
                      </div>
                      {(min != null || max != null) && (
                        <p className="text-xs text-muted-foreground">
                          Allowed range: {min?.toLocaleString() || 0} – {max?.toLocaleString() || "∞"} RWF
                        </p>
                      )}
                      {entered > 0 && commission > 0 && (
                        <div className="rounded-lg bg-muted/60 p-2 text-xs">
                          <div className="flex justify-between"><span className="text-muted-foreground">Product amount</span><span>{entered.toLocaleString()} RWF</span></div>
                          <div className="flex justify-between"><span className="text-muted-foreground">Service fee</span><span>+ {commission.toLocaleString()} RWF</span></div>
                          <div className="flex justify-between font-semibold text-foreground"><span>You pay</span><span>{buyerTotal.toLocaleString()} RWF</span></div>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            )}

            {/* Price and add to cart */}
            {variation && !amountMode && (
              <div className="mt-6 rounded-2xl border border-border/70 bg-card p-4 shadow-card sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <span className="text-3xl font-extrabold tracking-tight text-foreground">
                      {(variation.price * quantity).toLocaleString()} RWF
                    </span>
                    {discountInfo.hasDiscount && (
                      <span className="ml-2 text-sm text-muted-foreground line-through">
                        {(discountInfo.originalPrice * quantity).toLocaleString()} RWF
                      </span>
                    )}
                    {discountInfo.hasDiscount && (
                      <span className="ml-2 rounded-full bg-destructive px-2 py-0.5 text-[10px] font-bold text-destructive-foreground">
                        -{discountInfo.discountPercent}%
                      </span>
                    )}
                    <span className="ml-2 text-sm text-muted-foreground">
                      {variation.quantity} {variation.unit} × {quantity}
                    </span>
                    {isAdmin && rawVariation && (
                      <p className="mt-1 text-xs text-muted-foreground">
                        Seller price: {(rawVariation.price * quantity).toLocaleString()} RWF
                      </p>
                    )}
                    {isAdmin && fees?.commission_mode === "embedded" && rawVariation && (
                      <p className="mt-1 text-xs text-primary">
                        ✓ Includes {getCommissionAmount(rawVariation.price, selectedMarket).toLocaleString()} RWF service fee
                        {discountInfo.hasDiscount && ` (also applied to discounted price)`}
                      </p>
                    )}
                  </div>
                </div>

                {pricing?.closed && (
                  <div className="mt-4 rounded-xl border border-border bg-muted p-3 text-sm text-foreground">
                    <p className="font-semibold">This vendor is temporarily closed</p>
                    <p className="mt-0.5 text-xs">
                      {pricing.closedNote || "The vendor has paused sales for this product. Try another vendor or market."}
                    </p>
                  </div>
                )}
                {sellerLockMessage && (
                  <div className="mt-4 rounded-xl border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
                    {sellerLockMessage}
                  </div>
                )}

                <div className="mt-4 hidden items-center gap-2 sm:gap-3 md:flex">
                  <div className="flex items-center gap-1 rounded-full border border-border bg-background p-1">
                    <button
                      type="button"
                      disabled={sellerPurchaseLocked}
                      onClick={() => setQuantity(Math.max(1, quantity - 1))}
                      aria-label="Decrease quantity"
                      className="flex h-9 w-9 items-center justify-center rounded-full text-foreground transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <span className="w-7 text-center text-sm font-bold text-foreground">{quantity}</span>
                    <button
                      type="button"
                      disabled={sellerPurchaseLocked}
                      onClick={() => setQuantity(quantity + 1)}
                      aria-label="Increase quantity"
                      className="flex h-9 w-9 items-center justify-center rounded-full text-foreground transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                  <Button
                    className={`h-12 min-w-0 flex-1 rounded-xl ${selectedVariationInCart ? "bg-accent text-accent-foreground ring-1 ring-primary/20 hover:bg-accent/80" : ""}`}
                    size="lg"
                    disabled={pricing?.status !== "active" || !!pricing?.closed || sellerPurchaseLocked || isAddingSelectedVariation}
                    onClick={() => {
                      if (!variation) return;
                      void addToCart({
                        productId: product.id,
                        productName: product.name,
                        variationId: variation.id,
                        marketId: selectedMarket,
                        unitPrice: variation.price,
                        unit: variation.unit,
                        unitQuantity: variation.quantity,
                        quantity,
                      });
                    }}
                  >
                    {isAddingSelectedVariation ? <LoaderCircle className="mr-2 h-5 w-5 animate-spin" /> : selectedVariationInCart ? <Check className="mr-2 h-5 w-5" /> : <ShoppingCart className="mr-2 h-5 w-5" />}
                    {isAddingSelectedVariation ? "Adding…" : selectedVariationInCart ? "Added to Cart" : "Add to Cart"}
                  </Button>
                  <Button variant="outline" size="lg" className="h-12 w-12 shrink-0 rounded-xl px-0" onClick={() => toggleWishlist(product.id)} aria-label="Add to wishlist">
                    <Heart className={`h-5 w-5 ${isWishlisted(product.id) ? "fill-destructive text-destructive" : ""}`} />
                  </Button>
                  <Button
                    variant="outline"
                    size="lg"
                    className="h-12 w-12 shrink-0 rounded-xl px-0"
                    aria-label="Share product"
                    onClick={async () => {
                      // Share the public site URL so users see the branded domain.
                      // Social crawlers fetch this URL and get the OG tags rendered
                      // by the SPA (and the product-share edge function rewrites OG
                      // tags for bots hitting the same canonical path).
                      const url = `https://sokofresh.rw/products/${product.id}`;
                      const shareData = {
                        title: product.name,
                        text: product.description || `${product.name} on SokoFresh`,
                        url,
                      };
                      try {
                        if (navigator.share && /Mobi|Android|iPhone/i.test(navigator.userAgent)) {
                          await navigator.share(shareData);
                          return;
                        }
                      } catch { /* fall through to copy */ }
                      try {
                        await navigator.clipboard.writeText(url);
                        toast.success("Product link copied to clipboard");
                      } catch {
                        toast.error("Could not copy link");
                      }
                    }}
                  >
                    <Share2 className="h-5 w-5" />
                  </Button>
                </div>

              </div>
            )}

            {/* Assurance + seller */}
            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="flex items-start gap-2.5 rounded-2xl border border-border/70 bg-card p-3 shadow-soft">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent text-primary">
                  <Truck className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-foreground">Delivery across Kigali</p>
                  <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                    Fee calculated from your exact address at checkout.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2.5 rounded-2xl border border-border/70 bg-card p-3 shadow-soft">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent text-primary">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-foreground">Secure Mobile Money</p>
                  <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                    Pay by MoMo and confirm your order with ease.
                  </p>
                </div>
              </div>
            </div>
            {market && (
              <Link
                to={`/markets/${market.id}`}
                className="mt-3 flex items-center gap-3 rounded-2xl border border-border/70 bg-card p-3 shadow-soft transition-colors hover:border-primary/30"
              >
                {market.image_url ? (
                  <img src={market.image_url} alt={market.name} className="h-10 w-10 shrink-0 rounded-xl object-cover" />
                ) : (
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent text-primary">
                    <MapPin className="h-4 w-4" aria-hidden="true" />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Sold by</p>
                  <p className="mt-0.5 flex items-center gap-1.5 truncate text-sm font-bold text-foreground">
                    {market.name}
                    <Check className="h-3.5 w-3.5 shrink-0 text-secondary" aria-hidden="true" />
                  </p>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              </Link>
            )}
          </motion.div>
        </div>

        {/* Product information tabs */}
        <section className="mt-10 rounded-3xl border border-border/70 bg-card p-4 shadow-soft sm:mt-12 sm:p-7">
          <div className="-mx-1 flex gap-1 overflow-x-auto border-b border-border/60 scrollbar-none" role="tablist" aria-label="Product information">
            {([
              { key: "description", label: "Description" },
              { key: "storage", label: "Storage & tips" },
              { key: "reviews", label: "Reviews" },
              { key: "delivery", label: "Delivery & returns" },
            ] as const).map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={detailTab === tab.key}
                onClick={() => setDetailTab(tab.key)}
                className={`whitespace-nowrap border-b-2 px-4 py-2.5 text-[13px] font-semibold transition-colors ${
                  detailTab === tab.key
                    ? "border-primary text-primary"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="pt-5">
            {detailTab === "description" && (
              <div className="grid gap-6 lg:grid-cols-[1.4fr_.8fr]">
                <div className="space-y-3 text-sm leading-relaxed text-muted-foreground">
                  <p>{product.description || `${product.name} sourced from trusted local sellers.`}</p>
                  <p>Order fresh from your local market, pack it with care and enjoy it delivered to your door.</p>
                </div>
                <aside className="h-fit rounded-2xl border border-border/70 bg-background/60 p-4">
                  <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Quick facts</p>
                  <dl className="mt-3 space-y-2 text-sm">
                    <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Category</dt><dd className="font-semibold text-foreground">{product.category}</dd></div>
                    <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Markets</dt><dd className="font-semibold text-foreground">{uniqueMarketIds.length}</dd></div>
                    {market && (
                      <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Sold by</dt><dd className="truncate font-semibold text-foreground">{market.name}</dd></div>
                    )}
                  </dl>
                </aside>
              </div>
            )}
            {detailTab === "storage" && (
              <div className="grid gap-6 text-sm leading-relaxed text-muted-foreground lg:grid-cols-[1.4fr_.8fr]">
                <div className="space-y-3">
                  <p>Keep fresh items in a cool, well-ventilated place away from direct sunlight. Rinse gently before use and refrigerate cut produce in an airtight container.</p>
                  <p>For best flavour, enjoy within a few days of delivery. Check the packaging label for any specific storage guidance.</p>
                </div>
                <aside className="h-fit rounded-2xl border border-border/70 bg-background/60 p-4">
                  <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Freshness tips</p>
                  <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
                    <li>Store ripe fruit separately to slow ripening.</li>
                    <li>Keep leafy greens dry and chilled.</li>
                    <li>Wash only right before preparing.</li>
                  </ul>
                </aside>
              </div>
            )}
            {detailTab === "reviews" && (
              <div className="-mt-10">
                <ProductReviews productId={product.id} />
              </div>
            )}
            {detailTab === "delivery" && (
              <div className="grid gap-6 text-sm leading-relaxed text-muted-foreground lg:grid-cols-[1.4fr_.8fr]">
                <div className="space-y-3">
                  <p>Delivery fees are calculated from your exact address and chosen transport mode at checkout. Our agents buy and pack your order fresh from the market, and a rider brings it to your door.</p>
                  <p>If an item is unavailable, our team will contact you to agree on a replacement or a refund.</p>
                </div>
                <aside className="h-fit rounded-2xl border border-border/70 bg-background/60 p-4">
                  <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Returns</p>
                  <p className="mt-2 text-sm text-muted-foreground">Report an issue with your order from My Orders within 24 hours of delivery and our support team will help make it right.</p>
                </aside>
              </div>
            )}
          </div>
        </section>

        {/* Price comparison */}
        {product.marketPrices.length > 1 && (
          <motion.div
            className="mt-12"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
          >
            <SectionHeading kicker="Compare prices" title="Price Comparison Across Markets" subtitle="Compare prices and packaging across vendors in different markets." />
            <div ref={compareRef} className="mt-5 -mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-smooth px-4 pb-3 [scrollbar-width:thin] md:mx-0 md:px-0">
              {[...product.marketPrices, ...product.marketPrices].map((mp, loopIndex) => {
                const idx = loopIndex % product.marketPrices.length;
                const m = markets.find((mk) => mk.id === mp.marketId);
                const vendorLabel = `Vendor ${idx + 1}`;
                return (
                  <motion.div
                    key={`${mp.listingId}-${loopIndex < product.marketPrices.length ? "original" : "loop"}`}
                    initial={{ opacity: 0, y: 10 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: idx * 0.05 }}
                    className="group flex w-[82%] shrink-0 snap-start flex-col overflow-hidden rounded-3xl border border-border/70 bg-card shadow-soft transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lift sm:w-[46%] lg:w-[31.5%]"
                  >
                    <div className="relative aspect-[4/3] w-full overflow-hidden bg-muted">
                      {(mp.sellerImageUrl || product.image_url) ? (
                        <button type="button" className="h-full w-full" aria-label={`Enlarge ${product.name} photo`}
                          onClick={() => setLightbox({ src: (mp.sellerImageUrl || product.image_url)!, alt: `${product.name} – ${vendorLabel}` })}>
                          <img src={mp.sellerImageUrl || product.image_url!} alt={product.name} className="h-full w-full object-cover transition-transform group-hover:scale-105" />
                        </button>
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-5xl">🛒</div>
                      )}
                      <span className={`absolute right-2 top-2 rounded-full px-2.5 py-0.5 text-[11px] font-medium backdrop-blur-sm ${
                        mp.status === "active" && !mp.closed && !sellerLockMessages[mp.sellerId] ? "bg-primary/90 text-primary-foreground" : "bg-destructive/90 text-destructive-foreground"
                      }`}>
                        {sellerLockMessages[mp.sellerId] ? "seller locked" : sellerLocksLoading ? "checking" : mp.closed ? "closed" : mp.status}
                      </span>
                    </div>

                    <div className="flex flex-1 flex-col p-4">
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <MapPin className="h-3 w-3" />
                        <span className="truncate">{m?.name || "—"}</span>
                      </div>
                      <h3 className="mt-1 truncate text-base font-semibold text-foreground">{vendorLabel}</h3>

                      <div className="mt-3 space-y-2">
                        {mp.variations.map((v) => {
                          const vPrice = applyCommission(v.price, mp.marketId, mp.sellerId);
                          const isDisabled = mp.status !== "active" || !!mp.closed || sellerLocksLoading || !!sellerLockMessages[mp.sellerId];
                          return (
                            <div key={v.id} className="flex items-center gap-2 rounded-xl border border-border/60 bg-muted/40 px-3 py-2 text-sm">
                              {(() => {
                                const src = v.optionImage || mp.sellerImageUrl || product.image_url;
                                if (!src) return null;
                                const alt = v.optionTitle || `${product.name} ${v.quantity} ${v.unit}`;
                                return (
                                  <button type="button" onClick={() => setOptionDetail({ listingId: mp.listingId, variationId: v.id })} aria-label={`View option details: ${alt}`} className="shrink-0">
                                    <img src={src} alt={alt} loading="lazy" className="h-10 w-10 rounded-md object-cover" />
                                  </button>
                                );
                              })()}
                              <div className="min-w-0 flex-1">
                                <button type="button" onClick={() => setOptionDetail({ listingId: mp.listingId, variationId: v.id })} className="block w-full text-left">
                                {v.optionTitle && (
                                  <div className="truncate text-[13px] font-semibold text-foreground">{v.optionTitle}</div>
                                )}
                                <div className="text-xs text-muted-foreground">{v.quantity} {v.unit}</div>
                                <div className="font-semibold text-foreground">{vPrice.toLocaleString()} RWF</div>
                                {v.optionDescription && (
                                  <div className="text-[11px] text-muted-foreground leading-snug line-clamp-2">{v.optionDescription}</div>
                                )}
                                </button>
                              </div>
                              <Button
                                size="sm"
                                disabled={isDisabled || addingVariationIds.includes(v.id)}
                                onClick={() => {
                                  void addToCart({
                                    productId: product.id,
                                    productName: product.name,
                                    variationId: v.id,
                                    marketId: mp.marketId,
                                    unitPrice: vPrice,
                                    unit: v.unit,
                                    unitQuantity: v.quantity,
                                    quantity: 1,
                                  });
                                }}
                                className="h-8 shrink-0 px-3"
                                aria-label={addingVariationIds.includes(v.id) ? `Adding ${v.quantity} ${v.unit} to cart` : `Add ${v.quantity} ${v.unit} to cart`}
                              >
                                {addingVariationIds.includes(v.id) ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : cart?.items.some(item => item.variation_id === v.id) ? <Check className="h-3.5 w-3.5" /> : <ShoppingCart className="h-3.5 w-3.5" />}
                                <span className="ml-1 hidden sm:inline">{addingVariationIds.includes(v.id) ? "Adding" : "Add"}</span>
                              </Button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </motion.div>
        )}

        {/* Recommended / goes well with */}
        {product && <RecommendedProducts productId={product.id} sellerId={pricing?.sellerId} />}

      </main>
      <Dialog open={!!optionDetail} onOpenChange={(o) => !o && setOptionDetail(null)}>
        <DialogContent className="max-h-[90vh] max-w-md overflow-y-auto rounded-2xl p-4 sm:p-6">
          {(() => {
            const mp = product.marketPrices.find((x) => x.listingId === optionDetail?.listingId);
            const v = mp?.variations.find((x) => x.id === optionDetail?.variationId);
            if (!mp || !v) return <><DialogTitle className="sr-only">Option details</DialogTitle><DialogDescription className="sr-only">View product option details.</DialogDescription></>;
            const mk = markets.find((x) => x.id === mp.marketId);
            const base = applyCommission(v.price, mp.marketId, mp.sellerId);
            const d = getDiscountedPrice(mp.listingId, base);
            const img = v.optionImage || mp.sellerImageUrl || product.image_url;
            const sellerLockMessageForOption = sellerLockMessages[mp.sellerId];
            const disabled = mp.status !== "active" || !!mp.closed || sellerLocksLoading || !!sellerLockMessageForOption;
            const idx = product.marketPrices.indexOf(mp);
            return (
              <div className="space-y-4">
                <DialogTitle className="pr-6 text-lg">{v.optionTitle || `${product.name} · ${v.quantity} ${v.unit}`}</DialogTitle>
                <DialogDescription className="sr-only">Review product details and add this option to your cart.</DialogDescription>
                <div className="aspect-[4/3] w-full overflow-hidden rounded-xl bg-muted">
                  {img ? <img src={img} alt={v.optionTitle || product.name} className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-6xl">🛒</div>}
                </div>
                <div className="flex flex-wrap items-baseline gap-2">
                  <span className="text-2xl font-extrabold text-foreground">{d.finalPrice.toLocaleString()} RWF</span>
                  {d.hasDiscount && <span className="text-sm text-muted-foreground line-through">{d.originalPrice.toLocaleString()} RWF</span>}
                  {d.hasDiscount && <span className="rounded-full bg-destructive px-2 py-0.5 text-[10px] font-bold text-destructive-foreground">-{d.discountPercent}%</span>}
                </div>
                <dl className="grid grid-cols-2 gap-2 text-sm">
                  <div className="rounded-lg bg-muted/60 p-2"><dt className="text-xs text-muted-foreground">Product</dt><dd className="font-medium text-foreground break-words">{product.name}</dd></div>
                  <div className="rounded-lg bg-muted/60 p-2"><dt className="text-xs text-muted-foreground">Quantity / unit</dt><dd className="font-medium text-foreground">{v.quantity} {v.unit}</dd></div>
                  <div className="rounded-lg bg-muted/60 p-2"><dt className="text-xs text-muted-foreground">Market</dt><dd className="font-medium text-foreground break-words">{mk?.name || "—"}</dd></div>
                  <div className="rounded-lg bg-muted/60 p-2"><dt className="text-xs text-muted-foreground">Vendor</dt><dd className="font-medium text-foreground break-words">{isAdmin ? mp.sellerName : `Vendor ${idx + 1}`}</dd></div>
                  <div className="col-span-2 rounded-lg bg-muted/60 p-2"><dt className="text-xs text-muted-foreground">Category</dt><dd className="font-medium text-foreground">{product.category}</dd></div>
                </dl>
                {v.optionDescription && <p className="whitespace-pre-line break-words text-sm text-muted-foreground">{v.optionDescription}</p>}
                {mp.closed && <p className="rounded-lg bg-destructive/10 p-2 text-xs text-destructive">{mp.closedNote || "This vendor is temporarily closed."}</p>}
                {sellerLockMessageForOption && <p className="rounded-lg bg-destructive/10 p-2 text-xs text-destructive">{sellerLockMessageForOption}</p>}
                <Button className={`w-full rounded-xl ${cart?.items.some(item => item.variation_id === v.id) ? "bg-accent text-accent-foreground hover:bg-accent/90" : ""}`} size="lg" disabled={disabled || addingVariationIds.includes(v.id)} onClick={() => {
                  void addToCart({ productId: product.id, productName: product.name, variationId: v.id, marketId: mp.marketId, unitPrice: d.finalPrice, unit: v.unit, unitQuantity: v.quantity, quantity: 1 });
                  setOptionDetail(null);
                }}>
                  {addingVariationIds.includes(v.id) ? <LoaderCircle className="mr-2 h-5 w-5 animate-spin" /> : cart?.items.some(item => item.variation_id === v.id) ? <Check className="mr-2 h-5 w-5" /> : <ShoppingCart className="mr-2 h-5 w-5" />}
                  {addingVariationIds.includes(v.id) ? "Adding…" : cart?.items.some(item => item.variation_id === v.id) ? "Added to Cart" : "Add to Cart"}
                </Button>
              </div>
            );
          })()}
        </DialogContent>
      </Dialog>
      <Dialog open={!!lightbox} onOpenChange={(o) => !o && setLightbox(null)}>
        <DialogContent className="max-w-3xl p-2 sm:p-3">
          <DialogTitle className="sr-only">{lightbox?.alt || "Product image"}</DialogTitle>
          <DialogDescription className="sr-only">Expanded product image preview.</DialogDescription>
          {lightbox && <img src={lightbox.src} alt={lightbox.alt} className="max-h-[80vh] w-full rounded-md object-contain" />}
        </DialogContent>
      </Dialog>
      {variation && !amountMode && (
        <div className="fixed inset-x-3 bottom-3 z-40 flex items-center gap-2 rounded-2xl border border-border/70 bg-background/95 p-2 shadow-lift backdrop-blur-xl md:hidden">
          <div className="flex items-center gap-0.5 rounded-xl border border-border/70 bg-card p-0.5">
            <button
              type="button"
              disabled={sellerPurchaseLocked}
              onClick={() => setQuantity(Math.max(1, quantity - 1))}
              aria-label="Decrease quantity"
              className="flex h-10 w-10 items-center justify-center rounded-lg text-foreground transition-colors hover:bg-accent disabled:opacity-40"
            >
              <Minus className="h-4 w-4" aria-hidden="true" />
            </button>
            <span className="w-7 text-center text-sm font-extrabold text-foreground">{quantity}</span>
            <button
              type="button"
              disabled={sellerPurchaseLocked}
              onClick={() => setQuantity(quantity + 1)}
              aria-label="Increase quantity"
              className="flex h-10 w-10 items-center justify-center rounded-lg text-foreground transition-colors hover:bg-accent disabled:opacity-40"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <Button
            size="lg"
            className={`h-12 min-w-0 flex-1 rounded-xl px-3 text-sm ${selectedVariationInCart ? "bg-accent text-accent-foreground hover:bg-accent/90" : ""}`}
            disabled={pricing?.status !== "active" || !!pricing?.closed || sellerPurchaseLocked || isAddingSelectedVariation}
            onClick={() => {
              if (!variation) return;
              void addToCart({
                productId: product.id,
                productName: product.name,
                variationId: variation.id,
                marketId: selectedMarket,
                unitPrice: variation.price,
                unit: variation.unit,
                unitQuantity: variation.quantity,
                quantity,
              });
            }}
          >
            {isAddingSelectedVariation ? <LoaderCircle className="h-5 w-5 animate-spin" /> : selectedVariationInCart ? <Check className="h-5 w-5" /> : <ShoppingCart className="h-5 w-5" />}
            <span className="truncate">
              {isAddingSelectedVariation ? "Adding…" : selectedVariationInCart ? "Added to cart" : `Add to cart · ${(variation.price * quantity).toLocaleString()} RWF`}
            </span>
          </Button>
        </div>
      )}
      <Footer />
    </div>
  );
};

export default ProductDetail;
