import { Link, useParams } from "react-router-dom";
import { useState } from "react";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import ProductCard from "@/components/home/ProductCard";
import Seo from "@/components/seo/Seo";
import ProductGridSkeleton from "@/components/shared/ProductGridSkeleton";
import EmptyState from "@/components/shared/EmptyState";
import CategoryIcon from "@/components/shared/CategoryIcon";
import { useProducts, useCategories } from "@/hooks/useProducts";
import { useMarkets } from "@/hooks/useMarkets";
import { motion } from "framer-motion";
import { ArrowLeft, MapPin, Package, Search, Store, X } from "lucide-react";
import { Button } from "@/components/ui/button";

const MarketDetail = () => {
  const { id } = useParams();
  const { markets, loading: marketsLoading } = useMarkets();
  const market = markets.find((m) => m.id === id);
  const { products, loading: productsLoading } = useProducts(id);
  const { categories } = useCategories();
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState("name-asc");

  if (marketsLoading) {
    return (
      <div className="min-h-screen bg-background pb-20 md:pb-0">
        <Header />
        <main className="container py-8">
          <div className="h-56 animate-pulse rounded-3xl bg-muted sm:h-72" aria-hidden="true" />
          <p className="sr-only">Loading market…</p>
        </main>
      </div>
    );
  }

  if (!market) {
    return (
      <div className="min-h-screen bg-background pb-20 md:pb-0">
        <Header />
        <main className="container py-10">
          <EmptyState
            icon={Store}
            title="Market not found"
            description="This market may have moved or is no longer available. Explore other markets near you."
            action={
              <Button asChild className="rounded-xl">
                <Link to="/markets">Browse markets</Link>
              </Button>
            }
          />
        </main>
        <Footer />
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
  const marketCategories = categories.filter((c) => products.some((p) => p.categoryId === c.id));

  return (
    <div className="min-h-screen bg-background pb-20 md:pb-0">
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
        <section className="relative h-[300px] overflow-hidden sm:h-[360px]">
          {market.image_url ? (
            <img src={market.image_url} alt={market.name} className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-accent">
              <Store className="h-16 w-16 text-primary/40" aria-hidden="true" />
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-brand-ink/90 via-brand-ink/40 to-brand-ink/10" aria-hidden="true" />
          <div className="absolute inset-x-0 bottom-0">
            <div className="container pb-6 sm:pb-8">
              <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
                <Link
                  to="/markets"
                  className="mb-4 inline-flex items-center gap-1.5 rounded-full bg-background/90 px-3 py-1.5 text-xs font-semibold text-primary shadow-soft backdrop-blur transition-colors hover:bg-background"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> All markets
                </Link>
                <h1 className="text-balance text-3xl font-extrabold tracking-tight text-primary-foreground sm:text-4xl lg:text-5xl">
                  {market.name}
                </h1>
                {market.description && (
                  <p className="mt-2 line-clamp-2 max-w-2xl text-pretty text-sm text-primary-foreground/85 sm:text-base">
                    {market.description}
                  </p>
                )}
                <div className="mt-4 flex flex-wrap gap-2 text-xs font-semibold text-primary-foreground">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-foreground/15 px-3 py-1.5 backdrop-blur">
                    <Package className="h-3.5 w-3.5" aria-hidden="true" /> {products.length} {products.length === 1 ? "product" : "products"}
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-foreground/15 px-3 py-1.5 backdrop-blur">
                    <Store className="h-3.5 w-3.5" aria-hidden="true" /> {sellerIds.size} {sellerIds.size === 1 ? "seller" : "sellers"}
                  </span>
                  {(market.nearest_street || market.address) && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-foreground/15 px-3 py-1.5 backdrop-blur">
                      <MapPin className="h-3.5 w-3.5" aria-hidden="true" /> {market.nearest_street || market.address}
                    </span>
                  )}
                </div>
              </motion.div>
            </div>
          </div>
        </section>

        <div className="container py-5 sm:py-8">
          {/* Search and product sorting */}
          <div className="rounded-2xl border border-border/70 bg-card p-3 shadow-soft sm:p-4">
            <div className="flex min-w-0 gap-2 sm:gap-3">
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="Search products"
                  aria-label={`Search products at ${market.name}`}
                  className="h-11 w-full rounded-xl border border-border bg-muted/50 pl-10 pr-9 text-sm text-foreground outline-none transition-all placeholder:text-muted-foreground/80 focus:border-primary/40 focus:bg-card focus:ring-4 focus:ring-primary/10"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label="Clear product search"
                    className="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
              <select
                value={sortBy}
                onChange={(event) => setSortBy(event.target.value)}
                aria-label="Sort products"
                className="h-11 w-[6.75rem] shrink-0 rounded-xl border border-border bg-muted/50 px-2.5 text-xs font-medium text-foreground outline-none focus:border-primary/40 focus:bg-card focus:ring-4 focus:ring-primary/10 sm:w-52 sm:px-3 sm:text-sm"
              >
                <option value="name-asc">Name A–Z</option>
                <option value="name-desc">Name Z–A</option>
                <option value="price-asc">Price low</option>
                <option value="price-desc">Price high</option>
              </select>
            </div>

            {marketCategories.length > 0 && (
              <div className="mt-3 flex gap-2 overflow-x-auto pb-1 scrollbar-none">
                <button
                  type="button"
                  onClick={() => setSelectedCategory("all")}
                  aria-pressed={selectedCategory === "all"}
                  className={`shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-semibold transition-all ${
                    selectedCategory === "all"
                      ? "bg-primary text-primary-foreground shadow-soft"
                      : "border border-border bg-card text-muted-foreground hover:border-primary/30 hover:text-foreground"
                  }`}
                >
                  All Products
                </button>
                {marketCategories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.id)}
                    aria-pressed={selectedCategory === cat.id}
                    className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-semibold transition-all ${
                      selectedCategory === cat.id
                        ? "bg-primary text-primary-foreground shadow-soft"
                        : "border border-border bg-card text-muted-foreground hover:border-primary/30 hover:text-foreground"
                    }`}
                  >
                    <CategoryIcon name={cat.name} className="h-4 w-4" />
                    {cat.name}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="mt-5 flex items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">
              <span className="font-bold text-foreground">{sortedProducts.length}</span>{" "}
              {sortedProducts.length === 1 ? "product" : "products"} at {market.name}
            </p>
          </div>

          {/* Products grid */}
          {productsLoading ? (
            <ProductGridSkeleton count={8} className="mt-4" />
          ) : sortedProducts.length > 0 ? (
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4">
              {sortedProducts.map((product, i) => (
                <ProductCard key={product.id} product={product} marketId={market.id} index={i} />
              ))}
            </div>
          ) : (
            <EmptyState
              className="mt-4"
              icon={Search}
              title="No products found"
              description={query ? `No products match “${searchQuery.trim()}”. Try another search or category.` : "No products found in this category."}
              action={
                (query || selectedCategory !== "all") ? (
                  <Button
                    variant="outline"
                    className="rounded-xl"
                    onClick={() => { setSearchQuery(""); setSelectedCategory("all"); }}
                  >
                    Clear filters
                  </Button>
                ) : undefined
              }
            />
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default MarketDetail;
