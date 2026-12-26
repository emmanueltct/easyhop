import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import ProductCard from "@/components/home/ProductCard";
import Seo from "@/components/seo/Seo";
import PageIntro from "@/components/shared/PageIntro";
import ProductGridSkeleton from "@/components/shared/ProductGridSkeleton";
import EmptyState from "@/components/shared/EmptyState";
import CategoryIcon from "@/components/shared/CategoryIcon";
import { useProducts, useCategories } from "@/hooks/useProducts";
import { useMarkets } from "@/hooks/useMarkets";
import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { LayoutGrid, PackageSearch, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";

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

  const resetFilters = () => {
    setSelectedMarket("all");
    setSelectedCategory("all");
    setQuery("");
    const next = new URLSearchParams(searchParams);
    next.delete("category");
    next.delete("q");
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
  const hasActiveFilters = selectedCategory !== "all" || selectedMarket !== "all" || query.trim() !== "";

  return (
    <div className="min-h-screen bg-background pb-20 md:pb-0">
      <Seo title={seoTitle} description={seoDesc} path="/products" image={seoImage} />
      <Header />
      <main className="container py-6 sm:py-8">
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
          <PageIntro
            eyebrow="Fresh from local markets"
            title={activeCategory ? activeCategory.name : "All products"}
            description="Browse fresh produce, pantry staples and everyday essentials from markets near you."
            icon={LayoutGrid}
          >
            <div className="space-y-3">
              {/* Search + Sort */}
              <div className="flex flex-col gap-2 sm:flex-row">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => updateQuery(e.target.value)}
                    placeholder="Search products, markets or categories..."
                    aria-label="Search products"
                    className="h-12 w-full rounded-2xl border border-border bg-card pl-10 pr-10 text-sm text-foreground shadow-soft outline-none transition-all placeholder:text-muted-foreground/80 focus:border-primary/40 focus:ring-4 focus:ring-primary/10"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => updateQuery("")}
                      aria-label="Clear search"
                      className="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
                <select
                  value={sortBy}
                  onChange={(e) => updateSort(e.target.value)}
                  aria-label="Sort products"
                  className="h-12 rounded-2xl border border-border bg-card px-4 text-sm font-medium text-foreground shadow-soft outline-none transition-colors focus:border-primary/40 focus:ring-4 focus:ring-primary/10 sm:w-56"
                >
                  <option value="name-asc">Name (A–Z)</option>
                  <option value="name-desc">Name (Z–A)</option>
                  <option value="price-asc">Price (Low to High)</option>
                  <option value="price-desc">Price (High to Low)</option>
                  <option value="category">Category</option>
                  <option value="market">Market</option>
                </select>
              </div>

              {/* Market filter */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
                <span className="shrink-0 text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Markets</span>
                <button
                  type="button"
                  onClick={() => setSelectedMarket("all")}
                  aria-pressed={selectedMarket === "all"}
                  className={`shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-semibold transition-all ${
                    selectedMarket === "all"
                      ? "bg-primary text-primary-foreground shadow-soft"
                      : "border border-border bg-card text-muted-foreground hover:border-primary/30 hover:text-foreground"
                  }`}
                >
                  All Markets
                </button>
                {markets.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSelectedMarket(m.id)}
                    aria-pressed={selectedMarket === m.id}
                    className={`shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-semibold transition-all ${
                      selectedMarket === m.id
                        ? "bg-primary text-primary-foreground shadow-soft"
                        : "border border-border bg-card text-muted-foreground hover:border-primary/30 hover:text-foreground"
                    }`}
                  >
                    {m.name}
                  </button>
                ))}
              </div>

              {/* Category filter */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
                <span className="shrink-0 text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Categories</span>
                <button
                  type="button"
                  onClick={() => updateCategory("all")}
                  aria-pressed={selectedCategory === "all"}
                  className={`shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-semibold transition-all ${
                    selectedCategory === "all"
                      ? "bg-accent text-accent-foreground ring-1 ring-primary/20"
                      : "border border-border bg-card text-muted-foreground hover:border-primary/30 hover:text-foreground"
                  }`}
                >
                  All Categories
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => updateCategory(cat.id)}
                    aria-pressed={selectedCategory === cat.id}
                    className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-semibold transition-all ${
                      selectedCategory === cat.id
                        ? "bg-accent text-accent-foreground ring-1 ring-primary/20"
                        : "border border-border bg-card text-muted-foreground hover:border-primary/30 hover:text-foreground"
                    }`}
                  >
                    <CategoryIcon name={cat.name} className="h-4 w-4" />
                    {cat.name}
                  </button>
                ))}
              </div>
            </div>
          </PageIntro>
        </motion.div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            <span className="font-bold text-foreground">{filtered.length}</span>{" "}
            {filtered.length === 1 ? "product" : "products"}
            {selectedMarket !== "all" && markets.find((m) => m.id === selectedMarket) ? ` from ${markets.find((m) => m.id === selectedMarket)?.name}` : ""}
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-semibold text-primary shadow-soft transition-colors hover:border-primary/30 hover:bg-accent"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" /> Clear filters
            </button>
          )}
        </div>

        {productsLoading ? (
          <ProductGridSkeleton count={10} className="mt-4 md:grid-cols-5 xl:grid-cols-5" />
        ) : filtered.length > 0 ? (
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 xl:grid-cols-5">
            {filtered.map((product, i) => (
              <ProductCard
                key={product.id}
                product={product}
                marketId={selectedMarket !== "all" ? selectedMarket : undefined}
                index={i}
              />
            ))}
          </div>
        ) : (
          <EmptyState
            className="mt-4"
            icon={PackageSearch}
            title="No products found"
            description="Try a different search or clear a filter to discover more fresh picks from local markets."
            action={
              <Button variant="outline" onClick={resetFilters} className="rounded-xl">
                Clear filters
              </Button>
            }
          />
        )}
      </main>
      <Footer />
    </div>
  );
};

export default Products;
