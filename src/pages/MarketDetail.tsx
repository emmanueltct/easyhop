import { useParams } from "react-router-dom";
import { useState } from "react";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import ProductCard from "@/components/home/ProductCard";
import Seo from "@/components/seo/Seo";
import { useProducts, useCategories } from "@/hooks/useProducts";
import { useMarkets } from "@/hooks/useMarkets";
import { motion } from "framer-motion";
import { MapPin, Store, Package } from "lucide-react";

const MarketDetail = () => {
  const { id } = useParams();
  const { markets, loading: marketsLoading } = useMarkets();
  const market = markets.find((m) => m.id === id);
  const { products, loading: productsLoading } = useProducts(id);
  const { categories } = useCategories();
  const [selectedCategory, setSelectedCategory] = useState("all");

  if (marketsLoading) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <div className="container py-20 text-center text-muted-foreground">Loading...</div>
      </div>
    );
  }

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

  const filtered = selectedCategory === "all"
    ? products
    : products.filter((p) => p.categoryId === selectedCategory);

  // Get unique sellers count
  const sellerIds = new Set(products.flatMap(p => p.marketPrices.map(mp => mp.sellerId)));

  return (
    <div className="min-h-screen bg-background">
      <Seo
        title={market.name}
        description={
          market.description ||
          `Shop fresh items from ${market.name} on SokoFresh — ${products.length} products from ${sellerIds.size} sellers.`
        }
        path={`/markets/${market.id}`}
        image={market.image_url || undefined}
        type="website"
        jsonLd={{
          "@context": "https://schema.org",
          "@type": "Store",
          name: market.name,
          description: market.description || undefined,
          image: market.image_url || undefined,
          address: market.address || undefined,
        }}
      />
      <Header />
      <main>
        {/* Hero */}
        <div className="relative h-64 md:h-80 overflow-hidden">
          {market.image_url ? (
            <img src={market.image_url} alt={market.name} className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-muted text-8xl">🏪</div>
          )}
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
                <Package className="h-4 w-4" /> {products.length} Products
              </span>
              <span className="flex items-center gap-1">
                <Store className="h-4 w-4" /> {sellerIds.size} Sellers
              </span>
              {market.address && (
                <span className="flex items-center gap-1">
                  <MapPin className="h-4 w-4" /> {market.nearest_street || market.address}
                </span>
              )}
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
              .filter((c) => products.some((p) => p.categoryId === c.id))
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
          {productsLoading ? (
            <div className="py-16 text-center text-muted-foreground">Loading products...</div>
          ) : (
            <div className="grid gap-3 grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
              {filtered.map((product, i) => (
                <ProductCard key={product.id} product={product} marketId={market.id} index={i} />
              ))}
            </div>
          )}

          {!productsLoading && filtered.length === 0 && (
            <div className="py-16 text-center text-muted-foreground">
              No products found in this category.
            </div>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default MarketDetail;
