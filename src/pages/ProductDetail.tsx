import { useParams } from "react-router-dom";
import Header from "@/components/layout/Header";
import MobileNav from "@/components/layout/MobileNav";
import Footer from "@/components/layout/Footer";
import { products, markets } from "@/lib/mock-data";
import { motion } from "framer-motion";
import { Star, Heart, ShoppingCart, MapPin, Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCart } from "@/contexts/CartContext";
import { useState } from "react";

const productEmojis: Record<string, string> = {
  "Fresh Tomatoes": "🍅",
  "Sweet Bananas": "🍌",
  "Ripe Avocados": "🥑",
  "Farm Eggs": "🥚",
  "Irish Potatoes": "🥔",
  "Red Onions": "🧅",
};

const ProductDetail = () => {
  const { id } = useParams();
  const product = products.find((p) => p.id === id);
  const { addToCart } = useCart();
  const [selectedMarket, setSelectedMarket] = useState(product?.marketPrices[0]?.marketId || "");
  const [selectedVariation, setSelectedVariation] = useState(0);
  const [quantity, setQuantity] = useState(1);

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
  const variation = pricing?.variations[selectedVariation];
  const market = markets.find((m) => m.id === selectedMarket);

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="container py-8">
        <div className="grid gap-8 md:grid-cols-2">
          {/* Product image */}
          <motion.div
            className="flex items-center justify-center rounded-2xl bg-muted h-80 md:h-[28rem]"
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
          >
            <span className="text-9xl">{productEmojis[product.name] || "🛒"}</span>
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
            <p className="mt-1 text-sm text-muted-foreground">{product.seller}</p>

            <div className="mt-2 flex items-center gap-2">
              <div className="flex items-center gap-1 text-market-amber">
                <Star className="h-4 w-4 fill-current" />
                <span className="font-semibold">{product.rating}</span>
              </div>
              <span className="text-sm text-muted-foreground">({product.reviewCount} reviews)</span>
            </div>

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
                      {m?.name}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Variation selector */}
            {pricing && (
              <div className="mt-4">
                <h3 className="mb-2 text-sm font-semibold text-foreground">Select Size</h3>
                <div className="flex flex-wrap gap-2">
                  {pricing.variations.map((v, i) => (
                    <button
                      key={v.id}
                      onClick={() => setSelectedVariation(i)}
                      className={`rounded-xl border px-4 py-2 text-sm font-medium transition-all ${
                        selectedVariation === i
                          ? "border-accent bg-accent/10 text-accent-foreground"
                          : "border-border text-muted-foreground hover:border-accent/40"
                      }`}
                    >
                      {v.quantity} {v.unit} — {v.price.toLocaleString()} RWF
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Price and add to cart */}
            {variation && (
              <div className="mt-6 rounded-2xl border bg-muted/50 p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-2xl font-extrabold text-foreground">
                      {(variation.price * quantity).toLocaleString()} RWF
                    </span>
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
                  <Button className="flex-1 rounded-xl" size="lg" onClick={() => {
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
                  }}>
                    <ShoppingCart className="mr-2 h-5 w-5" /> Add to Cart
                  </Button>
                  <Button variant="outline" size="lg" className="rounded-xl">
                    <Heart className="h-5 w-5" />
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
                  <th className="pb-3 text-left font-semibold text-foreground">Options</th>
                </tr>
              </thead>
              <tbody>
                {product.marketPrices.map((mp) => {
                  const m = markets.find((mk) => mk.id === mp.marketId);
                  return (
                    <tr key={mp.marketId} className="border-b">
                      <td className="py-3 font-medium text-foreground">{m?.name}</td>
                      <td className="py-3">
                        <div className="flex flex-wrap gap-2">
                          {mp.variations.map((v) => (
                            <span key={v.id} className="rounded-lg bg-muted px-3 py-1 text-xs">
                              {v.quantity} {v.unit}: <strong>{v.price.toLocaleString()} RWF</strong>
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
      </main>
      <Footer />
      <MobileNav />
    </div>
  );
};

export default ProductDetail;
