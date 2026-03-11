import { useParams } from "react-router-dom";
import Header from "@/components/layout/Header";
import MobileNav from "@/components/layout/MobileNav";
import Footer from "@/components/layout/Footer";
import ProductCard from "@/components/home/ProductCard";
import { markets, products, categories } from "@/lib/mock-data";
import { motion } from "framer-motion";
import { MapPin, Store, Package } from "lucide-react";
import { useState } from "react";
import marketKigali from "@/assets/market-kigali.jpg";
import marketKimironko from "@/assets/market-kimironko.jpg";
import marketNyamata from "@/assets/market-nyamata.jpg";

const marketImages: Record<string, string> = {
  "kigali-modern": marketKigali,
  kimironko: marketKimironko,
  nyamata: marketNyamata,
};

const MarketDetail = () => {
  const { id } = useParams();
  const market = markets.find((m) => m.id === id);
  const [selectedCategory, setSelectedCategory] = useState("all");

  if (!market) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <div className="container py-20 text-center">
          <h1 className="text-2xl font-bold">Market not found</h1>
        </div>
      </div>
    );
  }

  const marketProducts = products.filter((p) =>
    p.marketPrices.some((mp) => mp.marketId === market.id)
  );

  const filtered =
    selectedCategory === "all"
      ? marketProducts
      : marketProducts.filter((p) => p.category === selectedCategory);

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main>
        {/* Hero */}
        <div className="relative h-64 md:h-80 overflow-hidden">
          <img
            src={marketImages[market.id]}
            alt={market.name}
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-foreground/80 to-foreground/20" />
          <div className="absolute bottom-0 left-0 right-0 container pb-6">
            <motion.h1
              className="text-3xl font-bold text-primary-foreground md:text-4xl"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
            >
              {market.name}
            </motion.h1>
            <p className="mt-2 text-primary-foreground/80">{market.description}</p>
            <div className="mt-3 flex gap-4 text-sm text-primary-foreground/70">
              <span className="flex items-center gap-1">
                <Package className="h-4 w-4" /> {market.productCount} Products
              </span>
              <span className="flex items-center gap-1">
                <Store className="h-4 w-4" /> {market.sellerCount} Sellers
              </span>
              <span className="flex items-center gap-1">
                <MapPin className="h-4 w-4" /> {market.lat.toFixed(2)}, {market.lng.toFixed(2)}
              </span>
            </div>
          </div>
        </div>

        <div className="container py-8">
          {/* Category filters */}
          <div className="mb-6 flex gap-2 overflow-x-auto pb-2">
            <button
              onClick={() => setSelectedCategory("all")}
              className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                selectedCategory === "all"
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-muted-foreground hover:bg-muted/80"
              }`}
            >
              All Products
            </button>
            {categories
              .filter((c) => marketProducts.some((p) => p.category === c.id))
              .map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                    selectedCategory === cat.id
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground hover:bg-muted/80"
                  }`}
                >
                  {cat.icon} {cat.name}
                </button>
              ))}
          </div>

          {/* Products grid */}
          <div className="grid gap-4 grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {filtered.map((product, i) => (
              <ProductCard key={product.id} product={product} marketId={market.id} index={i} />
            ))}
          </div>

          {filtered.length === 0 && (
            <div className="py-16 text-center text-muted-foreground">
              No products found in this category.
            </div>
          )}
        </div>
      </main>
      <Footer />
      <MobileNav />
    </div>
  );
};

export default MarketDetail;
