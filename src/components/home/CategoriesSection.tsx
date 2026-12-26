import { Link, useNavigate } from "react-router-dom";
import { useCategories } from "@/hooks/useProducts";
import SectionHeading from "@/components/shared/SectionHeading";
import CategoryIcon from "@/components/shared/CategoryIcon";
import { cn } from "@/lib/utils";

const categoryTones = [
  "bg-accent text-primary",
  "bg-brand-mint text-primary",
  "bg-muted text-primary",
  "bg-secondary/15 text-primary",
];

const CategoriesSection = () => {
  const navigate = useNavigate();
  const { categories, loading } = useCategories();

  return (
    <section className="container py-10 sm:py-14" id="categories">
      <SectionHeading
        kicker="Goodness in every aisle"
        title="Shop by category"
        subtitle="Find everything your kitchen needs"
        actionLabel="All categories"
        actionTo="/products"
      />

      {loading ? (
        <div className="-mx-4 flex gap-3 overflow-hidden px-4 sm:mx-0 sm:grid sm:grid-cols-4 sm:gap-4 sm:px-0 lg:grid-cols-6 xl:grid-cols-8" aria-hidden="true">
          {Array.from({ length: 8 }).map((_, index) => (
            <div key={index} className="flex w-[5.75rem] shrink-0 flex-col items-center gap-2 rounded-2xl border border-border/70 bg-card px-2 py-3 sm:w-auto sm:py-4">
              <div className="h-12 w-12 animate-pulse rounded-2xl bg-muted sm:h-14 sm:w-14" />
              <div className="h-3 w-12 animate-pulse rounded-full bg-muted" />
            </div>
          ))}
        </div>
      ) : categories.length ? (
        <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 scrollbar-none sm:mx-0 sm:grid sm:grid-cols-4 sm:gap-4 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-6 xl:grid-cols-8">
          {categories.map((category, index) => (
            <button
              key={category.id}
              type="button"
              className="group flex w-[5.75rem] shrink-0 snap-start flex-col items-center gap-2.5 rounded-2xl border border-border/70 bg-card px-2 py-3 text-center shadow-soft transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/25 hover:shadow-card sm:w-auto sm:py-4"
              onClick={() => navigate(`/products?category=${encodeURIComponent(category.id)}`)}
            >
              <span
                className={cn(
                  "flex h-12 w-12 items-center justify-center rounded-2xl transition-transform duration-200 group-hover:scale-105 sm:h-14 sm:w-14",
                  categoryTones[index % categoryTones.length],
                )}
              >
                <CategoryIcon name={category.name} className="h-6 w-6 sm:h-7 sm:w-7" />
              </span>
              <span className="w-full truncate text-xs font-semibold text-foreground sm:text-[13px]">
                {category.name}
              </span>
            </button>
          ))}
        </div>
      ) : (
        <p className="rounded-2xl border border-dashed border-border bg-card/60 py-8 text-center text-sm text-muted-foreground">
          Categories will appear here as they become available.
        </p>
      )}
    </section>
  );
};

export default CategoriesSection;
