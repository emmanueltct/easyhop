import { useNavigate, useParams } from "react-router-dom";
import { useState } from "react";
import Header from "@/components/layout/Header";
import InstallAppButton from "@/components/layout/InstallAppButton";
import Footer from "@/components/layout/Footer";
import ProductCard from "@/components/home/ProductCard";
import ProductGridSkeleton from "@/components/shared/ProductGridSkeleton";
import Seo from "@/components/seo/Seo";
import { useProducts, useCategories } from "@/hooks/useProducts";
import { useMarkets } from "@/hooks/useMarkets";
import { useCart } from "@/contexts/CartContext";
import { getCategoryIcon } from "@/lib/categoryIcons";
import { motion } from "framer-motion";
import { ArrowLeft, Search, ShoppingBag, X } from "lucide-react";

const MarketDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { itemCount, setIsOpen } = useCart();
  const { markets, loading: marketsLoading } = useMarkets();
  const market = markets.find((m) => m.id === id);
  const { products, loading: productsLoading } = useProducts(id);
  const { categories } = useCategories();
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState("name-asc");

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

  const query = searchQuery.trim().toLowerCase();
  const filtered = products.filter((product) => {
    const inCategory = selectedCategory === "all" || product.categoryId === selectedCategory;
    const matchesQuery = !query
      || product.name.toLowerCase().includes(query)
      || product.category.toLowerCase().includes(query)
      || market.name.toLowerCase().includes(query);
    return inCategory && matchesQuery;
  });
  const minPrice = (product: (typeof products)[number]) => {
    const prices = product.marketPrices.flatMap((listing) => listing.variations.map((variation) => Number(variation.price) || 0));
    return prices.length ? Math.min(...prices) : Infinity;
  };
  const sortedProducts = [...filtered].sort((a, b) => {
    switch (sortBy) {
      case "name-desc": return b.name.localeCompare(a.name);
      case "price-asc": return minPrice(a) - minPrice(b);
      case "price-desc": return minPrice(b) - minPrice(a);
      default: return a.name.localeCompare(b.name);
    }
  });

  // Get unique sellers count
  const sellerIds = new Set(products.flatMap(p => p.marketPrices.map(mp => mp.sellerId)));

  return (
    <div className="min-h-screen bg-background pb-24 md:pb-0">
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
        {/* Mobile app bar */}
        <div className="container flex items-center gap-3 pt-3 md:hidden">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="Go back"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border/70 bg-card text-foreground shadow-soft"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-lg font-extrabold tracking-tight text-foreground">{market.name}</h1>
            <p className="truncate text-[11px] text-muted-foreground">
              {products.length} {products.length === 1 ? "product" : "products"} · {sellerIds.size} {sellerIds.size === 1 ? "seller" : "sellers"}
            </p>
          </div>
          <InstallAppButton compact />
          <button
            type="button"
            onClick={() => setIsOpen(true)}
            aria-label={itemCount > 0 ? `Open cart, ${itemCount} items` : "Open cart"}
            className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border/70 bg-card text-foreground shadow-soft"
          >
            <ShoppingBag className="h-5 w-5" aria-hidden="true" />
            {itemCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground ring-2 ring-background">
                {itemCount}
              </span>
            )}
          </button>
        </div>

        {/* Hero (desktop) */}
        <div className="relative hidden h-64 md:block md:h-80 overflow-hidden">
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
          </div>
        </div>

        <div className="container py-4 sm:py-8">
          {/* Search and product sorting */}
          <div className="mb-4 flex min-w-0 gap-2 sm:mb-6 sm:gap-3">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <input
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search products"
                aria-label={`Search products at ${market.name}`}
                className="h-11 w-full rounded-full border border-border bg-card pl-10 pr-9 text-sm shadow-soft outline-none transition focus:border-primary/40 focus:ring-4 focus:ring-primary/10"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear product search"
                  className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            <select
              value={sortBy}
              onChange={(event) => setSortBy(event.target.value)}
              aria-label="Sort products"
              className="h-11 w-[6.75rem] shrink-0 rounded-full border border-border bg-card px-3 text-xs font-medium text-foreground shadow-soft outline-none focus:border-primary/40 focus:ring-4 focus:ring-primary/10 sm:w-52 sm:px-4 sm:text-sm"
            >
              <option value="name-asc">Name A–Z</option>
              <option value="name-desc">Name Z–A</option>
              <option value="price-asc">Price low</option>
              <option value="price-desc">Price high</option>
            </select>
          </div>

          {/* Category filters */}
          <div className="-mx-4 mb-5 flex gap-2 overflow-x-auto px-4 pb-1 scrollbar-none sm:mx-0 sm:mb-6 sm:px-0">
            <button
              onClick={() => setSelectedCategory("all")}
              className={`whitespace-nowrap rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors sm:px-4 sm:text-sm ${
                selectedCategory === "all"
                  ? "border-primary bg-primary text-primary-foreground shadow-soft"
                  : "border-border bg-card text-muted-foreground hover:border-primary/30"
              }`}
            >
              All Products
            </button>
            {categories
              .filter((c) => products.some((p) => p.categoryId === c.id))
              .map((cat) => {
                const Icon = getCategoryIcon(cat.name);
                return (
                  <button
                    key={cat.id}
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors sm:px-4 sm:text-sm ${
                      selectedCategory === cat.id
                        ? "border-primary bg-primary text-primary-foreground shadow-soft"
                        : "border-border bg-card text-muted-foreground hover:border-primary/30"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" /> {cat.name}
                  </button>
                );
              })}
          </div>

          {/* Products grid */}
          {productsLoading ? (
            <ProductGridSkeleton count={8} className="md:grid-cols-3 lg:grid-cols-4" />
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
              {sortedProducts.map((product, i) => (
                <ProductCard key={product.id} product={product} marketId={market.id} index={i} />
              ))}
            </div>
          )}

          {!productsLoading && sortedProducts.length === 0 && (
            <div className="py-16 text-center text-muted-foreground">
              {query ? `No products match “${searchQuery.trim()}”. Try another search or category.` : "No products found in this category."}
            </div>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default MarketDetail;
