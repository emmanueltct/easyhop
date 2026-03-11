import { motion } from "framer-motion";
import { Star, Heart, ShoppingCart } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useCart } from "@/contexts/CartContext";
import type { Product } from "@/lib/mock-data";

interface ProductCardProps {
  product: Product;
  marketId?: string;
  index: number;
}

const productEmojis: Record<string, string> = {
  "Fresh Tomatoes": "🍅",
  "Sweet Bananas": "🍌",
  "Ripe Avocados": "🥑",
  "Farm Eggs": "🥚",
  "Irish Potatoes": "🥔",
  "Red Onions": "🧅",
};

const ProductCard = ({ product, marketId, index }: ProductCardProps) => {
  const { addToCart } = useCart();
  const selectedMarket = marketId || product.marketPrices[0]?.marketId;
  const pricing = product.marketPrices.find((mp) => mp.marketId === selectedMarket);
  const lowestVariation = pricing
    ? pricing.variations.reduce((min, v) => v.price < min.price ? v : min, pricing.variations[0])
    : null;
  const lowestPrice = lowestVariation?.price || 0;

  const handleAddToCart = (e: React.MouseEvent) => {
    e.preventDefault();
    if (!lowestVariation || !pricing) return;
    addToCart({
      productId: product.id,
      productName: product.name,
      variationId: lowestVariation.id,
      marketId: selectedMarket,
      unitPrice: lowestVariation.price,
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
      <div className="group overflow-hidden rounded-2xl border bg-card shadow-market transition-all hover:shadow-card-hover">
        <Link to={`/products/${product.id}`} className="relative block h-44 overflow-hidden bg-muted">
          <div className="flex h-full items-center justify-center text-7xl">
            {productEmojis[product.name] || "🛒"}
          </div>
          {!product.inStock && (
            <div className="absolute inset-0 flex items-center justify-center bg-foreground/50">
              <span className="rounded-full bg-destructive px-3 py-1 text-xs font-bold text-destructive-foreground">
                Out of Stock
              </span>
            </div>
          )}
          <button className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-background/80 text-muted-foreground opacity-0 transition-all group-hover:opacity-100 hover:text-destructive">
            <Heart className="h-4 w-4" />
          </button>
        </Link>

        <div className="p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="text-xs font-medium text-primary">{product.category}</span>
              <h3 className="mt-0.5 font-bold text-card-foreground">{product.name}</h3>
            </div>
            <div className="flex items-center gap-1 text-xs text-market-amber">
              <Star className="h-3.5 w-3.5 fill-current" />
              <span className="font-semibold">{product.rating}</span>
            </div>
          </div>

          <p className="mt-1 text-xs text-muted-foreground">{product.seller}</p>

          <div className="mt-3 flex items-center justify-between">
            <div>
              <span className="text-lg font-extrabold text-foreground">{lowestPrice.toLocaleString()} RWF</span>
              {pricing && pricing.variations.length > 1 && (
                <span className="ml-1 text-xs text-muted-foreground">
                  / {pricing.variations[0].quantity} {pricing.variations[0].unit}
                </span>
              )}
            </div>
            <Button size="sm" className="rounded-xl h-9 w-9 p-0" onClick={handleAddToCart}>
              <ShoppingCart className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>
    </motion.div>
  );
};

export default ProductCard;
