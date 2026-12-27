import Header from "@/components/layout/Header";
import InstallAppButton from "@/components/layout/InstallAppButton";
import Footer from "@/components/layout/Footer";
import ProductCard from "@/components/home/ProductCard";
import Seo from "@/components/seo/Seo";
import ProductGridSkeleton from "@/components/shared/ProductGridSkeleton";
import EmptyState from "@/components/shared/EmptyState";
import FilterSidebar, { emptyCatalogFilters, type CatalogFilters } from "@/components/products/FilterSidebar";
import { useProducts, useCategories } from "@/hooks/useProducts";
import { useMarkets } from "@/hooks/useMarkets";
import { supabase } from "@/integrations/supabase/client";
import { getCategoryIcon } from "@/lib/categoryIcons";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, Search, SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

const Products = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const lastUrlCategory = useRef(searchParams.get("category") || "");

  const initialCategory = searchParams.get("category");
  const [filters, setFilters] = useState<CatalogFilters>({
    ...emptyCatalogFilters,
    categories: initialCategory ? [initialCategory] : [],
  });
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(searchParams.get("focus") === "search" || !!searchParams.get("q"));
  const [query, setQuery] = useState(searchParams.get("q") || "");
  const [sortBy, setSortBy] = useState<string>(searchParams.get("sort") || "name-asc");
  const [promotedIds, setPromotedIds] = useState<string[]>([]);

  const { products, loading: productsLoading } = useProducts();
  const { categories } = useCategories();
  const { markets } = useMarkets();

  useEffect(() => {
    let cancelled = false;
    supabase
      .from("product_promotions")
      .select("id, product:products(id)")
      .eq("hidden", false)
      .order("score", { ascending: false })
      .limit(60)
      .then(({ data }) => {
        if (cancelled) return;
        setPromotedIds(
          ((data as any[]) || [])
            .map((row) => row.product?.id)
            .filter((id): id is string => typeof id === "string"),
        );
      });
    return () => { cancelled = true; };
  }, []);

  // Sync state <- URL (category links from home, back/forward navigation)
  useEffect(() => {
    const catUrl = searchParams.get("category") || "";
    if (catUrl !== lastUrlCategory.current) {
      lastUrlCategory.current = catUrl;
      setFilters((prev) => ({ ...prev, categories: catUrl ? [catUrl] : [] }));
    }
    const qUrl = searchParams.get("q") || "";
    setQuery((prev) => (prev === qUrl ? prev : qUrl));
    const sortUrl = searchParams.get("sort") || "name-asc";
    setSortBy((prev) => (prev === sortUrl ? prev : sortUrl));
    if (searchParams.get("focus") === "search") {
      setSearchOpen(true);
      const timer = window.setTimeout(() => searchInputRef.current?.focus(), 60);
      return () => window.clearTimeout(timer);
    }
  }, [searchParams]);

  const updateQuery = (value: string) => {
    setQuery(value);
    const next = new URLSearchParams(searchParams);
    if (!value.trim()) next.delete("q"); else next.set("q", value);
    next.delete("focus");
    setSearchParams(next, { replace: true });
  };

  const updateSort = (value: string) => {
    setSortBy(value);
    const next = new URLSearchParams(searchParams);
    if (value === "name-asc") next.delete("sort"); else next.set("sort", value);
    setSearchParams(next, { replace: true });
  };

  const applyFilters = (next: CatalogFilters) => {
    setFilters(next);
    const nextCategory = next.categories.length === 1 ? next.categories[0] : "";
    lastUrlCategory.current = nextCategory;
    const params = new URLSearchParams(searchParams);
    if (nextCategory) params.set("category", nextCategory); else params.delete("category");
    params.delete("focus");
    setSearchParams(params, { replace: true });
  };

  const clearFilters = () => applyFilters(emptyCatalogFilters);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const product of products) {
      if (!product.categoryId) continue;
      counts[product.categoryId] = (counts[product.categoryId] || 0) + 1;
    }
    return counts;
  }, [products]);

  const marketCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const product of products) {
      const ids = new Set(product.marketPrices.map((mp) => mp.marketId));
      for (const marketId of ids) counts[marketId] = (counts[marketId] || 0) + 1;
    }
    return counts;
  }, [products]);

  const priceBound = useMemo(() => {
    let max = 0;
    for (const product of products) {
      for (const listing of product.marketPrices) {
        for (const variation of listing.variations) {
          const price = Number(variation.price) || 0;
          if (price > max) max = price;
        }
      }
    }
    return Math.max(1000, Math.ceil(max / 500) * 500);
  }, [products]);

  const q = query.trim().toLowerCase();
  const matchedCategoryIds = q ? categories.filter((c) => c.name.toLowerCase().includes(q)).map((c) => c.id) : [];
  const matchedMarketIds = q ? markets.filter((m) => m.name.toLowerCase().includes(q)).map((m) => m.id) : [];
  const minPriceFilter = filters.minPrice ? Number(filters.minPrice) : 0;
  const maxPriceFilter = filters.maxPrice ? Number(filters.maxPrice) : Infinity;

  const minPrice = (p: (typeof products)[number]) => {
    const prices = (p.marketPrices || []).flatMap((mp) => (mp.variations || []).map((v) => Number(v.price) || 0)).filter(Boolean);
    return prices.length ? Math.min(...prices) : Infinity;
  };
  const firstMarketName = (p: (typeof products)[number]) => {
    const mid = p.marketPrices?.[0]?.marketId;
    return markets.find((m) => m.id === mid)?.name || "";
  };

  let filtered = products.filter((product) => {
    if (filters.categories.length && !filters.categories.includes(product.categoryId || "")) return false;
    if (filters.markets.length && !product.marketPrices.some((mp) => filters.markets.includes(mp.marketId))) return false;
    if (filters.inStockOnly && !product.marketPrices.some((mp) => mp.status === "active" && !mp.closed && mp.variations.length > 0)) return false;
    if (filters.onOfferOnly && !promotedIds.includes(product.id)) return false;
    const productMin = minPrice(product);
    if (Number.isFinite(productMin) && (productMin < minPriceFilter || productMin > maxPriceFilter)) return false;
    if (q) {
      const matches =
        product.name.toLowerCase().includes(q)
        || matchedCategoryIds.includes(product.categoryId || "")
        || (product.marketPrices || []).some((mp) => matchedMarketIds.includes(mp.marketId));
      if (!matches) return false;
    }
    return true;
  });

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

  const activeCategory = filters.categories.length === 1 ? categories.find((c) => c.id === filters.categories[0]) : undefined;
  const seoTitle = activeCategory ? `${activeCategory.name} — Product listing` : "Product listing";
  const seoDesc = activeCategory
    ? `Browse ${activeCategory.name.toLowerCase()} from all local markets on SokoFresh.`
    : "Browse all fresh products available from local markets on SokoFresh.";
  const seoImage = (activeCategory as any)?.image_url || undefined;

  const chips: Array<{ key: string; label: string; onRemove: () => void }> = [
    ...filters.categories.map((id) => ({
      key: `category-${id}`,
      label: categories.find((c) => c.id === id)?.name || "Category",
      onRemove: () => applyFilters({ ...filters, categories: filters.categories.filter((c) => c !== id) }),
    })),
    ...filters.markets.map((id) => ({
      key: `market-${id}`,
      label: markets.find((m) => m.id === id)?.name || "Market",
      onRemove: () => applyFilters({ ...filters, markets: filters.markets.filter((m) => m !== id) }),
    })),
    ...(filters.minPrice || filters.maxPrice
      ? [{
          key: "price",
          label: `${filters.minPrice ? Number(filters.minPrice).toLocaleString() : "0"} – ${filters.maxPrice ? Number(filters.maxPrice).toLocaleString() : "Any"} RWF`,
          onRemove: () => applyFilters({ ...filters, minPrice: "", maxPrice: "" }),
        }]
      : []),
    ...(filters.inStockOnly
      ? [{ key: "in-stock", label: "In stock", onRemove: () => applyFilters({ ...filters, inStockOnly: false }) }]
      : []),
    ...(filters.onOfferOnly
      ? [{ key: "on-offer", label: "On offer", onRemove: () => applyFilters({ ...filters, onOfferOnly: false }) }]
      : []),
    ...(query.trim()
      ? [{ key: "query", label: `“${query.trim()}”`, onRemove: () => updateQuery("") }]
      : []),
  ];

  const sidebarProps = {
    categories,
    categoryCounts,
    markets,
    marketCounts,
    totalCount: products.length,
    priceBound,
    value: filters,
    onApply: (next: CatalogFilters) => {
      applyFilters(next);
      setFiltersOpen(false);
    },
    onClear: clearFilters,
  };

  return (
    <div className="min-h-screen bg-background pb-24 md:pb-0">
      <Seo title={seoTitle} description={seoDesc} path="/products" image={seoImage} />
      <Header />
      <main className="container py-4 sm:py-7">
        <h1 className="sr-only">Product listing</h1>

        {/* Mobile app bar */}
        <div className="mb-3 flex items-center gap-1 md:hidden">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="Go back"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-foreground transition-colors hover:bg-accent"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <p className="min-w-0 flex-1 truncate text-center text-[17px] font-bold tracking-tight text-foreground">
            {activeCategory ? activeCategory.name : "Fresh Produce"}
          </p>
          <InstallAppButton compact />
          <button
            type="button"
            onClick={() => {
              if (searchOpen && !query) {
                setSearchOpen(false);
              } else {
                setSearchOpen(true);
                window.setTimeout(() => searchInputRef.current?.focus(), 50);
              }
            }}
            aria-label="Search products"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-foreground transition-colors hover:bg-accent"
          >
            <Search className="h-5 w-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setFiltersOpen(true)}
            aria-label="Open filters"
            className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-foreground transition-colors hover:bg-accent"
          >
            <SlidersHorizontal className="h-5 w-5" aria-hidden="true" />
            {chips.length > 0 && (
              <span className="absolute right-1 top-1 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-primary px-1 text-[9px] font-bold text-primary-foreground">
                {chips.length}
              </span>
            )}
          </button>
        </div>

        {/* Mobile category chips */}
        <div className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1 scrollbar-none lg:hidden" role="group" aria-label="Browse categories">
          <button
            type="button"
            onClick={() => applyFilters({ ...filters, categories: [] })}
            className={`whitespace-nowrap rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
              filters.categories.length === 0
                ? "bg-primary text-primary-foreground shadow-soft"
                : "border border-border/70 bg-card text-muted-foreground hover:text-foreground"
            }`}
          >
            All
          </button>
          {categories.map((cat) => {
            const active = filters.categories.length === 1 && filters.categories[0] === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => applyFilters({ ...filters, categories: [cat.id] })}
                className={`whitespace-nowrap rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                  active
                    ? "bg-primary text-primary-foreground shadow-soft"
                    : "border border-border/70 bg-card text-muted-foreground hover:text-foreground"
                }`}
              >
                {cat.name}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col gap-5 lg:flex-row lg:gap-7">
          {/* Desktop filter sidebar */}
          <aside className="hidden w-[268px] shrink-0 lg:block">
            <div className="sticky top-24 max-h-[calc(100dvh-7rem)] overflow-y-auto scrollbar-none">
              <FilterSidebar {...sidebarProps} />
            </div>
          </aside>

          <div className="min-w-0 flex-1">
            {/* Search */}
            <div className={`${searchOpen ? "block" : "hidden sm:block"} relative`}>
              <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => updateQuery(e.target.value)}
                placeholder="Search groceries, markets or categories..."
                aria-label="Search products"
                className="h-11 w-full rounded-full border border-border bg-card pl-11 pr-11 text-sm shadow-soft outline-none transition-colors placeholder:text-muted-foreground/80 focus:border-primary/40 focus:ring-4 focus:ring-primary/10 sm:h-12"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => updateQuery("")}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>

            {/* Chips + controls (desktop / tablet) */}
            <div className="mt-4 hidden flex-wrap items-center justify-between gap-2.5 sm:flex">
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                {chips.length === 0 ? (
                  <span className="hidden text-xs text-muted-foreground sm:inline">
                    <b className="font-semibold text-foreground">{filtered.length}</b> {filtered.length === 1 ? "product" : "products"}
                  </span>
                ) : (
                  chips.map((chip) => (
                    <span
                      key={chip.key}
                      className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground shadow-soft"
                    >
                      {chip.label}
                      <button
                        type="button"
                        onClick={chip.onRemove}
                        aria-label={`Remove ${chip.label} filter`}
                        className="flex h-4 w-4 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                      >
                        <X className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </span>
                  ))
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFiltersOpen(true)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-card px-3 text-xs font-semibold text-foreground shadow-soft lg:hidden"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" /> Filters
                  {chips.length > 0 && (
                    <span className="flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-primary px-1 text-[9px] font-bold text-primary-foreground">
                      {chips.length}
                    </span>
                  )}
                </button>
                <select
                  value={sortBy}
                  onChange={(e) => updateSort(e.target.value)}
                  aria-label="Sort products"
                  className="h-9 rounded-full border border-border bg-card px-3 text-xs font-medium text-foreground shadow-soft outline-none focus:border-primary/40"
                >
                  <option value="name-asc">Name (A–Z)</option>
                  <option value="name-desc">Name (Z–A)</option>
                  <option value="price-asc">Price (Low to High)</option>
                  <option value="price-desc">Price (High to Low)</option>
                  <option value="category">Category</option>
                  <option value="market">Market</option>
                </select>
                {chips.length > 0 && (
                  <button
                    type="button"
                    onClick={() => { clearFilters(); updateQuery(""); }}
                    className="hidden items-center gap-1 text-xs font-semibold text-primary transition-colors hover:text-primary/80 sm:inline-flex"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" /> Clear filters
                  </button>
                )}
              </div>
            </div>

            {/* Product grid */}
            {productsLoading ? (
              <div className="mt-3 sm:mt-4">
                <ProductGridSkeleton count={9} className="sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3" />
              </div>
            ) : filtered.length === 0 ? (
              <div className="mt-3 sm:mt-4">
                <EmptyState
                  icon={Search}
                  title="No products match your filters"
                  description="Try removing a filter or searching for something else."
                  action={
                    <Button variant="outline" className="rounded-full" onClick={() => { clearFilters(); updateQuery(""); }}>
                      Clear all filters
                    </Button>
                  }
                />
              </div>
            ) : (
              <div className="mt-3 grid grid-cols-2 gap-3 sm:mt-4 sm:gap-4 lg:grid-cols-3">
                {filtered.map((product, i) => (
                  <ProductCard key={product.id} product={product} index={i} />
                ))}
              </div>
            )}
          </div>
        </div>
      </main>
      <Footer />

      {/* Mobile filters drawer */}
      <Dialog open={filtersOpen} onOpenChange={setFiltersOpen}>
        <DialogContent className="max-h-[88dvh] w-[calc(100vw-1.25rem)] max-w-sm overflow-x-hidden overflow-y-auto rounded-3xl p-3 sm:p-4">
          <DialogTitle className="sr-only">Filter products</DialogTitle>
          <DialogDescription className="sr-only">Choose categories, markets, price range and availability, then apply filters.</DialogDescription>
          <div className="mb-2 flex items-center justify-between gap-3 px-2">
            <span className="text-xs font-semibold text-muted-foreground">Sort by</span>
            <select
              value={sortBy}
              onChange={(e) => updateSort(e.target.value)}
              aria-label="Sort products"
              className="h-9 rounded-full border border-border bg-card px-3 text-xs font-medium text-foreground outline-none"
            >
              <option value="name-asc">Name (A–Z)</option>
              <option value="name-desc">Name (Z–A)</option>
              <option value="price-asc">Price (Low to High)</option>
              <option value="price-desc">Price (High to Low)</option>
              <option value="category">Category</option>
              <option value="market">Market</option>
            </select>
          </div>
          <FilterSidebar {...sidebarProps} className="border-0 p-2 shadow-none" />
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Products;
