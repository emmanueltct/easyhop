import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import ProductCard from "@/components/home/ProductCard";
import Seo from "@/components/seo/Seo";
import { useProducts, useCategories } from "@/hooks/useProducts";
import { useMarkets } from "@/hooks/useMarkets";
import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";

const Products = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedCategory, setSelectedCategory] = useState(searchParams.get("category") || "all");
  const [selectedMarket, setSelectedMarket] = useState("all");
  const [query, setQuery] = useState(searchParams.get("q") || "");
  const [sortBy, setSortBy] = useState<string>(searchParams.get("sort") || "name-asc");
  const { products, loading: productsLoading } = useProducts(selectedMarket !== "all" ? selectedMarket : undefined);
  const { categories } = useCategories();
  const { markets } = useMarkets();

  // Sync state <-> URL when category changes (e.g. from home page click)
  useEffect(() => {
    const fromUrl = searchParams.get("category") || "all";
    if (fromUrl !== selectedCategory) setSelectedCategory(fromUrl);
    const qUrl = searchParams.get("q") || "";
    if (qUrl !== query) setQuery(qUrl);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const updateCategory = (id: string) => {
    setSelectedCategory(id);
    const next = new URLSearchParams(searchParams);
    if (id === "all") next.delete("category"); else next.set("category", id);
    setSearchParams(next, { replace: true });
  };

  const updateQuery = (v: string) => {
    setQuery(v);
    const next = new URLSearchParams(searchParams);
    if (!v.trim()) next.delete("q"); else next.set("q", v);
    setSearchParams(next, { replace: true });
  };

  const updateSort = (v: string) => {
    setSortBy(v);
    const next = new URLSearchParams(searchParams);
    if (v === "name-asc") next.delete("sort"); else next.set("sort", v);
    setSearchParams(next, { replace: true });
  };

  const q = query.trim().toLowerCase();
  const matchedCategoryIds = q ? categories.filter((c) => c.name.toLowerCase().includes(q)).map((c) => c.id) : [];
  const matchedMarketIds = q ? markets.filter((m) => m.name.toLowerCase().includes(q)).map((m) => m.id) : [];

  let filtered = selectedCategory === "all"
    ? products
    : products.filter((p) => p.categoryId === selectedCategory);
  if (q) {
    filtered = filtered.filter((p) =>
      p.name.toLowerCase().includes(q)
      || matchedCategoryIds.includes(p.categoryId || "")
      || (p.marketPrices || []).some((mp: any) => matchedMarketIds.includes(mp.marketId))
    );
  }

  const minPrice = (p: any) => {
    const prices = (p.marketPrices || []).flatMap((mp: any) => (mp.variations || []).map((v: any) => Number(v.price) || 0));
    return prices.length ? Math.min(...prices) : Infinity;
  };
  const firstMarketName = (p: any) => {
    const mid = p.marketPrices?.[0]?.marketId;
    return markets.find((m) => m.id === mid)?.name || "";
  };
  filtered = [...filtered].sort((a, b) => {
    switch (sortBy) {
      case "name-desc": return b.name.localeCompare(a.name);
      case "price-asc": return minPrice(a) - minPrice(b);
      case "price-desc": return minPrice(b) - minPrice(a);
      case "category": return (a.category || "").localeCompare(b.category || "");
      case "market": return firstMarketName(a).localeCompare(firstMarketName(b));
      case "name-asc":
      default: return a.name.localeCompare(b.name);
    }
  });

  const activeCategory = categories.find((c) => c.id === selectedCategory);
  const seoTitle = activeCategory ? `${activeCategory.name} — Products` : "All Products";
  const seoDesc = activeCategory
    ? `Browse ${activeCategory.name.toLowerCase()} from all local markets on SokoFresh.`
    : "Browse all fresh products available from local markets on SokoFresh.";
  const seoImage = (activeCategory as any)?.image_url || undefined;

  return (
    <div className="min-h-screen bg-background">
      <Seo title={seoTitle} description={seoDesc} path="/products" image={seoImage} />
      <Header />
      <main className="container py-8">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <h1 className="text-3xl font-bold text-foreground md:text-4xl">All Products</h1>
          <p className="mt-2 text-muted-foreground">Browse fresh produce from all markets</p>
        </motion.div>

        {/* Search + Sort */}
        <div className="mt-6 flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={query}
            onChange={(e) => updateQuery(e.target.value)}
            placeholder="Search products, markets or categories..."
            className="w-full rounded-xl border bg-muted/50 px-4 py-2 text-sm outline-none transition-colors focus:border-primary focus:bg-background"
          />
          <select
            value={sortBy}
            onChange={(e) => updateSort(e.target.value)}
            aria-label="Sort products"
            className="rounded-xl border bg-muted/50 px-3 py-2 text-sm outline-none transition-colors focus:border-primary focus:bg-background sm:w-56"
          >
            <option value="name-asc">Name (A–Z)</option>
            <option value="name-desc">Name (Z–A)</option>
            <option value="price-asc">Price (Low to High)</option>
            <option value="price-desc">Price (High to Low)</option>
            <option value="category">Category</option>
            <option value="market">Market</option>
          </select>
        </div>

        {/* Filters */}
        <div className="mt-6 space-y-3">
          {/* Market filter */}
          <div className="flex gap-2 overflow-x-auto pb-2">
            <button
              onClick={() => setSelectedMarket("all")}
              className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                selectedMarket === "all"
                  ? "bg-accent text-accent-foreground"
                  : "bg-muted text-muted-foreground"
              }`}
            >
              All Markets
            </button>
            {markets.map((m) => (
              <button
                key={m.id}
                onClick={() => setSelectedMarket(m.id)}
                className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                  selectedMarket === m.id
                    ? "bg-accent text-accent-foreground"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {m.name}
              </button>
            ))}
          </div>

          {/* Category filter */}
          <div className="flex gap-2 overflow-x-auto pb-2">
            <button
              onClick={() => updateCategory("all")}
              className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                selectedCategory === "all"
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-muted-foreground"
              }`}
            >
              All Categories
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                onClick={() => updateCategory(cat.id)}
                className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                  selectedCategory === cat.id
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {cat.icon} {cat.name}
              </button>
            ))}
          </div>
        </div>

        {productsLoading ? (
          <div className="py-16 text-center text-muted-foreground">Loading products...</div>
        ) : (
          <div className="mt-6 grid gap-3 grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {filtered.map((product, i) => (
              <ProductCard
                key={product.id}
                product={product}
                marketId={selectedMarket !== "all" ? selectedMarket : undefined}
                index={i}
              />
            ))}
          </div>
        )}

        {!productsLoading && filtered.length === 0 && (
          <div className="py-16 text-center text-muted-foreground">
            No products found matching your filters.
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
};

export default Products;
