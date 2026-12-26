import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import ProductCard from "@/components/home/ProductCard";
import Seo from "@/components/seo/Seo";
import ProductGridSkeleton from "@/components/shared/ProductGridSkeleton";
import { useProducts, useCategories } from "@/hooks/useProducts";
import { useMarkets } from "@/hooks/useMarkets";
import { useCart } from "@/contexts/CartContext";
import { getCategoryIcon } from "@/lib/categoryIcons";
import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, Heart, Search, ShoppingBag, X } from "lucide-react";

const Products = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { itemCount, setIsOpen } = useCart();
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
    <div className="min-h-screen bg-background pb-24 md:pb-0">
      <Seo title={seoTitle} description={seoDesc} path="/products" image={seoImage} />
      <Header />
      <main className="container py-4 sm:py-8">
        {/* Mobile app bar */}
        <div className="mb-4 flex items-center gap-3 md:hidden">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="Go back"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border/70 bg-card text-foreground shadow-soft"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-lg font-extrabold tracking-tight text-foreground">
              {activeCategory ? activeCategory.name : "Fresh products"}
            </h1>
            <p className="truncate text-[11px] text-muted-foreground">
              {filtered.length} {filtered.length === 1 ? "item" : "items"} · {markets.length} local {markets.length === 1 ? "market" : "markets"}
            </p>
          </div>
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

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="hidden md:block">
          <h1 className="text-3xl font-bold text-foreground md:text-4xl">All Products</h1>
          <p className="mt-2 text-muted-foreground">Browse fresh produce from all markets</p>
        </motion.div>

        {/* Search + Sort */}
        <div className="flex flex-col gap-2 sm:mt-6 sm:flex-row">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <input
              type="text"
              value={query}
              onChange={(e) => updateQuery(e.target.value)}
              placeholder="Search groceries, markets or categories..."
              aria-label="Search products"
              className="h-11 w-full rounded-full border border-border bg-card pl-11 pr-10 text-sm shadow-soft outline-none transition-colors placeholder:text-muted-foreground/80 focus:border-primary/40 focus:ring-4 focus:ring-primary/10"
            />
            {query && (
              <button
                type="button"
                onClick={() => updateQuery("")}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
          <select
            value={sortBy}
            onChange={(e) => updateSort(e.target.value)}
            aria-label="Sort products"
            className="h-11 rounded-full border border-border bg-card px-4 text-sm font-medium text-foreground shadow-soft outline-none transition-colors focus:border-primary/40 focus:ring-4 focus:ring-primary/10 sm:w-56"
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
        <div className="mt-4 space-y-2.5 sm:mt-6">
          {/* Market filter */}
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 scrollbar-none sm:mx-0 sm:px-0">
            <button
              onClick={() => setSelectedMarket("all")}
              className={`whitespace-nowrap rounded-full border px-4 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                selectedMarket === "all"
                  ? "border-primary bg-primary text-primary-foreground shadow-soft"
                  : "border-border bg-card text-muted-foreground hover:border-primary/30"
              }`}
            >
              All Markets
            </button>
            {markets.map((m) => (
              <button
                key={m.id}
                onClick={() => setSelectedMarket(m.id)}
                className={`whitespace-nowrap rounded-full border px-4 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                  selectedMarket === m.id
                    ? "border-primary bg-primary text-primary-foreground shadow-soft"
                    : "border-border bg-card text-muted-foreground hover:border-primary/30"
                }`}
              >
                {m.name}
              </button>
            ))}
          </div>

          {/* Category filter */}
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 scrollbar-none sm:mx-0 sm:px-0">
            <button
              onClick={() => updateCategory("all")}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors sm:px-4 sm:text-sm ${
                selectedCategory === "all"
                  ? "border-primary bg-primary text-primary-foreground shadow-soft"
                  : "border-border bg-card text-muted-foreground hover:border-primary/30"
              }`}
            >
              All Categories
            </button>
            {categories.map((cat) => {
              const Icon = getCategoryIcon(cat.name);
              return (
                <button
                  key={cat.id}
                  onClick={() => updateCategory(cat.id)}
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
        </div>

        <div className="mt-4 flex items-center justify-between text-xs sm:hidden">
          <span className="text-muted-foreground">
            <b className="text-foreground">{filtered.length}</b> {filtered.length === 1 ? "product" : "products"}
          </span>
          <Link to="/wishlist" className="inline-flex items-center gap-1 font-semibold text-primary">
            <Heart className="h-3.5 w-3.5" aria-hidden="true" /> Wishlist
          </Link>
        </div>

        {productsLoading ? (
          <div className="mt-3 sm:mt-6">
            <ProductGridSkeleton count={8} className="sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5" />
          </div>
        ) : (
          <div className="mt-3 grid grid-cols-2 gap-3 sm:mt-6 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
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
