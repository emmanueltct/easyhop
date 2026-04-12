import { useParams } from "react-router-dom";
import Header from "@/components/layout/Header";
import MobileNav from "@/components/layout/MobileNav";
import Footer from "@/components/layout/Footer";
import { useProduct } from "@/hooks/useProducts";
import { usePlatformFees } from "@/hooks/usePlatformFees";
import { useDiscounts } from "@/hooks/useDiscounts";
import { useMarkets } from "@/hooks/useMarkets";
import { motion } from "framer-motion";
import { Star, Heart, ShoppingCart, MapPin, Minus, Plus, Banknote } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useCart } from "@/contexts/CartContext";
import { useWishlist } from "@/hooks/useWishlist";
import { useState } from "react";
import { toast } from "sonner";
import ProductReviews from "@/components/product/ProductReviews";

const ProductDetail = () => {
  const { id } = useParams();
  const { product, loading } = useProduct(id);
  const { markets } = useMarkets();
  const { addToCart } = useCart();
  const { toggleWishlist, isWishlisted } = useWishlist();
  const { applyCommission } = usePlatformFees();
  const { getDiscountedPrice } = useDiscounts();
  const [selectedMarket, setSelectedMarket] = useState("");
  const [selectedVariation, setSelectedVariation] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [amountMode, setAmountMode] = useState(false);
  const [amountValue, setAmountValue] = useState("");

  // Set default market when product loads
  if (product && !selectedMarket && product.marketPrices.length > 0) {
    setTimeout(() => setSelectedMarket(product.marketPrices[0].marketId), 0);
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <div className="container py-20 text-center text-muted-foreground">Loading...</div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <div className="container py-20 text-center">
          <h1 className="text-2xl font-bold">Product not found</h1>
        </div>
      </div>
    );
  }

  const pricing = product.marketPrices.find((mp) => mp.marketId === selectedMarket);
  const rawVariation = pricing?.variations[selectedVariation];
  // Create a version with commission-applied price for display
  const commissionPrice = rawVariation ? applyCommission(rawVariation.price, selectedMarket) : 0;
  // Apply discount on top of commission price
  const discountInfo = pricing?.listingId && rawVariation
    ? getDiscountedPrice(pricing.listingId, commissionPrice)
    : { finalPrice: commissionPrice, hasDiscount: false, discountPercent: 0, originalPrice: commissionPrice };
  const variation = rawVariation ? { ...rawVariation, price: discountInfo.finalPrice } : null;
  const market = markets.find((m) => m.id === selectedMarket);

  const handleAddByAmount = () => {
    const amount = parseFloat(amountValue);
    if (!amount || amount <= 0 || !variation || !pricing) { toast.error("Enter a valid amount"); return; }
    // Calculate quantity based on amount
    const pricePerUnit = variation.price / variation.quantity;
    const calcQty = Math.floor(amount / variation.price);
    if (calcQty <= 0) { toast.error("Amount too low for this price"); return; }
    addToCart({
      productId: product.id,
      productName: `${product.name} (~${amount} RWF worth)`,
      variationId: variation.id,
      marketId: selectedMarket,
      unitPrice: variation.price,
      unit: variation.unit,
      unitQuantity: variation.quantity,
      quantity: calcQty,
    });
  };

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="container py-8">
        <div className="grid gap-8 md:grid-cols-2">
          {/* Product image */}
          <motion.div
            className="flex items-center justify-center rounded-2xl bg-muted h-80 md:h-[28rem] overflow-hidden"
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
          >
            {product.image_url ? (
              <img src={product.image_url} alt={product.name} className="h-full w-full object-cover" />
            ) : (
              <span className="text-9xl">🛒</span>
            )}
          </motion.div>

          {/* Product info */}
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.1 }}
          >
            <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
              {product.category}
            </span>
            <h1 className="mt-3 text-3xl font-bold text-foreground">{product.name}</h1>
            <p className="mt-1 text-sm text-muted-foreground">{pricing?.sellerName}</p>

            <p className="mt-4 text-muted-foreground">{product.description}</p>

            {/* Market selector */}
            <div className="mt-6">
              <h3 className="mb-2 text-sm font-semibold text-foreground">Select Market</h3>
              <div className="flex flex-wrap gap-2">
                {product.marketPrices.map((mp) => {
                  const m = markets.find((mk) => mk.id === mp.marketId);
                  return (
                    <button
                      key={mp.marketId}
                      onClick={() => { setSelectedMarket(mp.marketId); setSelectedVariation(0); }}
                      className={`flex items-center gap-1.5 rounded-xl border px-4 py-2 text-sm font-medium transition-all ${
                        selectedMarket === mp.marketId
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border text-muted-foreground hover:border-primary/40"
                      }`}
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      {m?.name || "Unknown Market"}
                      {mp.status !== "active" && (
                        <span className="ml-1 text-[10px] text-destructive">({mp.status})</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Variation selector */}
            {pricing && pricing.variations.length > 0 && (
              <div className="mt-4">
                <h3 className="mb-2 text-sm font-semibold text-foreground">Select Size</h3>
                <div className="flex flex-wrap gap-2">
                  {pricing.variations.map((v, i) => {
                    const vCommissionPrice = applyCommission(v.price, selectedMarket);
                    const vDiscountInfo = pricing.listingId
                      ? getDiscountedPrice(pricing.listingId, vCommissionPrice)
                      : { finalPrice: vCommissionPrice, hasDiscount: false, discountPercent: 0, originalPrice: vCommissionPrice };
                    return (
                      <button
                        key={v.id}
                        onClick={() => setSelectedVariation(i)}
                        className={`rounded-xl border px-4 py-2 text-sm font-medium transition-all ${
                          selectedVariation === i
                            ? "border-accent bg-accent/10 text-accent-foreground"
                            : "border-border text-muted-foreground hover:border-accent/40"
                        }`}
                      >
                        {v.quantity} {v.unit} — {vDiscountInfo.finalPrice.toLocaleString()} RWF
                        {vDiscountInfo.hasDiscount && (
                          <span className="ml-1 text-xs text-muted-foreground line-through">{vDiscountInfo.originalPrice.toLocaleString()}</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Amount request mode */}
            {product.allowAmountRequest && pricing?.status === "active" && variation && (
              <div className="mt-4">
                <button
                  onClick={() => setAmountMode(!amountMode)}
                  className={`flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-medium transition-all ${
                    amountMode ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground"
                  }`}
                >
                  <Banknote className="h-4 w-4" /> Buy by amount (e.g., 200 RWF worth)
                </button>
                {amountMode && (
                  <div className="mt-2 flex items-center gap-2">
                    <Input
                      type="number"
                      placeholder="Enter amount in RWF"
                      value={amountValue}
                      onChange={e => setAmountValue(e.target.value)}
                      className="w-[200px]"
                    />
                    <span className="text-sm text-muted-foreground">RWF</span>
                    <Button size="sm" onClick={handleAddByAmount}>
                      <ShoppingCart className="mr-1 h-4 w-4" /> Add
                    </Button>
                  </div>
                )}
              </div>
            )}

            {/* Price and add to cart */}
            {variation && !amountMode && (
              <div className="mt-6 rounded-2xl border bg-muted/50 p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-2xl font-extrabold text-foreground">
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
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => setQuantity(Math.max(1, quantity - 1))}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border bg-background text-foreground"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <span className="w-8 text-center font-bold">{quantity}</span>
                    <button
                      onClick={() => setQuantity(quantity + 1)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border bg-background text-foreground"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="mt-4 flex gap-3">
                  <Button
                    className="flex-1 rounded-xl"
                    size="lg"
                    disabled={pricing?.status !== "active"}
                    onClick={() => {
                      if (!variation) return;
                      addToCart({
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
                    <ShoppingCart className="mr-2 h-5 w-5" /> Add to Cart
                  </Button>
                  <Button variant="outline" size="lg" className="rounded-xl" onClick={() => toggleWishlist(product.id)}>
                    <Heart className={`h-5 w-5 ${isWishlisted(product.id) ? "fill-destructive text-destructive" : ""}`} />
                  </Button>
                </div>

                {market && (
                  <p className="mt-3 flex items-center gap-1 text-xs text-muted-foreground">
                    <MapPin className="h-3 w-3" /> Shopping from {market.name}
                  </p>
                )}
              </div>
            )}
          </motion.div>
        </div>

        {/* Price comparison */}
        {product.marketPrices.length > 1 && (
          <motion.div
            className="mt-12"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
          >
            <h2 className="text-xl font-bold text-foreground">Price Comparison Across Markets</h2>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b">
                    <th className="pb-3 text-left font-semibold text-foreground">Market</th>
                    <th className="pb-3 text-left font-semibold text-foreground">Seller</th>
                    <th className="pb-3 text-left font-semibold text-foreground">Status</th>
                    <th className="pb-3 text-left font-semibold text-foreground">Options</th>
                  </tr>
                </thead>
                <tbody>
                  {product.marketPrices.map((mp) => {
                    const m = markets.find((mk) => mk.id === mp.marketId);
                    return (
                      <tr key={mp.marketId} className="border-b">
                        <td className="py-3 font-medium text-foreground">{m?.name || "Unknown"}</td>
                        <td className="py-3 text-muted-foreground">{mp.sellerName}</td>
                        <td className="py-3">
                          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                            mp.status === "active" ? "bg-primary/10 text-primary" : "bg-destructive/10 text-destructive"
                          }`}>
                            {mp.status}
                          </span>
                        </td>
                        <td className="py-3">
                          <div className="flex flex-wrap gap-2">
                            {mp.variations.map((v) => (
                              <span key={v.id} className="rounded-lg bg-muted px-3 py-1 text-xs">
                                {v.quantity} {v.unit}: <strong>{applyCommission(v.price, mp.marketId).toLocaleString()} RWF</strong>
                              </span>
                            ))}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </motion.div>
        )}

        {/* Reviews */}
        {product && <ProductReviews productId={product.id} />}
      </main>
      <Footer />
      <MobileNav />
    </div>
  );
};

export default ProductDetail;
