import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import type { DbCategory } from "@/hooks/useProducts";
import type { DbMarket } from "@/hooks/useMarkets";
import { Button } from "@/components/ui/button";

export interface CatalogFilters {
  categories: string[];
  markets: string[];
  minPrice: string;
  maxPrice: string;
  inStockOnly: boolean;
  onOfferOnly: boolean;
}

export const emptyCatalogFilters: CatalogFilters = {
  categories: [],
  markets: [],
  minPrice: "",
  maxPrice: "",
  inStockOnly: false,
  onOfferOnly: false,
};

interface FilterSidebarProps {
  categories: DbCategory[];
  categoryCounts: Record<string, number>;
  markets: DbMarket[];
  marketCounts: Record<string, number>;
  totalCount: number;
  priceBound: number;
  value: CatalogFilters;
  onApply: (filters: CatalogFilters) => void;
  onClear: () => void;
  className?: string;
}

const FilterCheckbox = ({
  checked,
  label,
  count,
  onClick,
}: {
  checked: boolean;
  label: string;
  count?: number;
  onClick: () => void;
}) => (
  <button
    type="button"
    role="checkbox"
    aria-checked={checked}
    onClick={onClick}
    className="group flex w-full items-center justify-between gap-2 rounded-lg py-1.5 text-left transition-colors hover:text-primary"
  >
    <span className="flex min-w-0 items-center gap-2.5">
      <span
        className={`flex h-[17px] w-[17px] shrink-0 items-center justify-center rounded-[5px] border transition-colors ${
          checked ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card group-hover:border-primary/50"
        }`}
      >
        {checked && <Check className="h-3 w-3" aria-hidden="true" />}
      </span>
      <span className={`truncate text-[13px] ${checked ? "font-semibold text-foreground" : "font-medium text-muted-foreground"}`}>
        {label}
      </span>
    </span>
    {count !== undefined && <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">{count}</span>}
  </button>
);

const FilterSidebar = ({
  categories,
  categoryCounts,
  markets,
  marketCounts,
  totalCount,
  priceBound,
  value,
  onApply,
  onClear,
  className = "",
}: FilterSidebarProps) => {
  const [draft, setDraft] = useState<CatalogFilters>(value);
  useEffect(() => setDraft(value), [value]);

  const minValue = Math.min(priceBound, Math.max(0, Number(draft.minPrice) || 0));
  const maxValue = Math.min(priceBound, Math.max(0, draft.maxPrice === "" ? priceBound : Number(draft.maxPrice) || priceBound));
  const low = Math.min(minValue, maxValue);
  const high = Math.max(minValue, maxValue);
  const bound = Math.max(1, priceBound);

  const setMin = (raw: string) => {
    const next = raw.replace(/[^\d]/g, "");
    setDraft((d) => ({ ...d, minPrice: next, maxPrice: d.maxPrice && Number(next) > Number(d.maxPrice) ? next : d.maxPrice }));
  };
  const setMax = (raw: string) => {
    const next = raw.replace(/[^\d]/g, "");
    setDraft((d) => ({ ...d, maxPrice: next, minPrice: d.minPrice && Number(next) < Number(d.minPrice) ? next : d.minPrice }));
  };

  const toggleCategory = (id: string) => {
    setDraft((d) => ({
      ...d,
      categories: d.categories.includes(id) ? d.categories.filter((c) => c !== id) : [...d.categories, id],
    }));
  };
  const toggleMarket = (id: string) => {
    setDraft((d) => ({
      ...d,
      markets: d.markets.includes(id) ? d.markets.filter((m) => m !== id) : [...d.markets, id],
    }));
  };

  const handleClear = () => {
    setDraft(emptyCatalogFilters);
    onClear();
  };

  return (
    <aside
      className={`w-full min-w-0 rounded-[22px] border border-border/70 bg-card p-5 shadow-soft ${className}`}
      aria-label="Product filters"
    >
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-[15px] font-bold text-foreground">Filters</h2>
        <button
          type="button"
          onClick={handleClear}
          className="inline-flex items-center gap-1 text-xs font-semibold text-primary transition-colors hover:text-primary/80"
        >
          Clear all
        </button>
      </div>

      <div className="space-y-5">
        <section>
          <h3 className="mb-2 text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">Category</h3>
          <div className="space-y-0.5">
            <FilterCheckbox
              checked={draft.categories.length === 0}
              label="All categories"
              count={totalCount}
              onClick={() => setDraft((d) => ({ ...d, categories: [] }))}
            />
            {categories.map((category) => (
              <FilterCheckbox
                key={category.id}
                checked={draft.categories.includes(category.id)}
                label={category.name}
                count={categoryCounts[category.id] || 0}
                onClick={() => toggleCategory(category.id)}
              />
            ))}
          </div>
        </section>

        <section>
          <h3 className="mb-2 text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">Market</h3>
          <div className="space-y-0.5">
            {markets.map((market) => (
              <FilterCheckbox
                key={market.id}
                checked={draft.markets.includes(market.id)}
                label={market.name.replace(/\s*market$/i, "")}
                count={marketCounts[market.id] || 0}
                onClick={() => toggleMarket(market.id)}
              />
            ))}
          </div>
        </section>

        <section>
          <h3 className="mb-2 text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">Price range</h3>
          <div className="flex items-center gap-2">
            <label className="flex h-11 min-w-0 flex-1 items-center gap-1 rounded-xl border border-border bg-background px-3 text-xs text-muted-foreground focus-within:border-primary/40">
              <span className="shrink-0">From</span>
              <input
                inputMode="numeric"
                value={draft.minPrice}
                onChange={(e) => setMin(e.target.value)}
                placeholder="0"
                aria-label="Minimum price"
                className="w-0 min-w-0 flex-1 bg-transparent text-right text-[13px] font-semibold text-foreground outline-none"
              />
              <span className="shrink-0 text-[10px] font-semibold">RWF</span>
            </label>
            <label className="flex h-11 min-w-0 flex-1 items-center gap-1 rounded-xl border border-border bg-background px-3 text-xs text-muted-foreground focus-within:border-primary/40">
              <span className="shrink-0">To</span>
              <input
                inputMode="numeric"
                value={draft.maxPrice}
                onChange={(e) => setMax(e.target.value)}
                placeholder={priceBound.toLocaleString()}
                aria-label="Maximum price"
                className="w-0 min-w-0 flex-1 bg-transparent text-right text-[13px] font-semibold text-foreground outline-none"
              />
              <span className="shrink-0 text-[10px] font-semibold">RWF</span>
            </label>
          </div>
          <div className="range-pair mt-3.5">
            <div className="track" aria-hidden="true" />
            <div
              className="fill"
              style={{ left: `${(low / bound) * 100}%`, right: `${100 - (high / bound) * 100}%` }}
              aria-hidden="true"
            />
            <input
              type="range"
              min={0}
              max={priceBound}
              step={100}
              value={low}
              onChange={(e) => setMin(e.target.value)}
              aria-label="Minimum price slider"
            />
            <input
              type="range"
              min={0}
              max={priceBound}
              step={100}
              value={high}
              onChange={(e) => setMax(e.target.value)}
              aria-label="Maximum price slider"
            />
          </div>
        </section>

        <section>
          <h3 className="mb-2 text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">Availability</h3>
          <div className="space-y-0.5">
            <FilterCheckbox
              checked={draft.inStockOnly}
              label="In stock only"
              onClick={() => setDraft((d) => ({ ...d, inStockOnly: !d.inStockOnly }))}
            />
            <FilterCheckbox
              checked={draft.onOfferOnly}
              label="On offer"
              onClick={() => setDraft((d) => ({ ...d, onOfferOnly: !d.onOfferOnly }))}
            />
          </div>
        </section>

        <Button className="h-12 w-full rounded-2xl" onClick={() => onApply(draft)}>
          Apply filters
        </Button>
      </div>
    </aside>
  );
};

export default FilterSidebar;
