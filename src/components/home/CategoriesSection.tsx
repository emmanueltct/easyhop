import { useNavigate } from "react-router-dom";
import { useCategories } from "@/hooks/useProducts";
import SectionHeading from "@/components/shared/SectionHeading";
import { getCategoryIcon } from "@/lib/categoryIcons";
import { cn } from "@/lib/utils";

const categoryTones = [
  "bg-brand-citrus/20 text-brand-ink",
  "bg-accent text-primary",
  "bg-secondary/15 text-primary",
  "bg-muted text-foreground",
];

const CategoriesSection = () => {
  const navigate = useNavigate();
  const { categories, loading } = useCategories();

  return (
    <section className="container pb-2 pt-4 sm:py-14" id="categories">
      <SectionHeading
        kicker="Goodness in every aisle"
        title="Shop by category"
        subtitle="Find everything your kitchen needs, sorted the way you shop."
        actionLabel="All categories"
        actionTo="/products"
        actionClassName="hidden sm:inline-flex"
        className="hidden sm:flex"
      />

      {loading ? (
        <div className="-mx-4 flex gap-3 overflow-hidden px-4 sm:mx-0 sm:grid sm:grid-cols-5 sm:gap-3 sm:px-0 lg:grid-cols-7 xl:grid-cols-9" aria-hidden="true">
          {Array.from({ length: 9 }).map((_, index) => (
            <div key={index} className="flex w-[4.6rem] shrink-0 flex-col items-center gap-2 sm:w-auto sm:gap-2.5 sm:rounded-2xl sm:border sm:border-border/70 sm:bg-card sm:px-2.5 sm:py-4">
              <div className="h-14 w-14 animate-pulse rounded-full bg-muted sm:h-[52px] sm:w-[52px] sm:rounded-2xl" />
              <div className="h-3 w-14 animate-pulse rounded-full bg-muted" />
            </div>
          ))}
        </div>
      ) : categories.length ? (
        <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 scrollbar-none sm:mx-0 sm:grid sm:grid-cols-5 sm:gap-3 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-7 xl:grid-cols-9">
          {categories.map((category, index) => {
            const Icon = getCategoryIcon(category.name);
            return (
              <button
                key={category.id}
                type="button"
                className="group flex w-[4.6rem] shrink-0 snap-start flex-col items-center gap-2 text-center sm:w-auto sm:gap-2.5 sm:rounded-2xl sm:border sm:border-border/70 sm:bg-card sm:px-2.5 sm:py-4 sm:shadow-soft sm:transition-all sm:duration-200 sm:hover:-translate-y-1 sm:hover:border-primary/25 sm:hover:shadow-card"
                onClick={() => navigate(`/products?category=${encodeURIComponent(category.id)}`)}
              >
                <span
                  className={cn(
                    "flex h-14 w-14 items-center justify-center rounded-full transition-transform duration-200 group-hover:scale-105 sm:h-[52px] sm:w-[52px] sm:rounded-2xl",
                    categoryTones[index % categoryTones.length],
                  )}
                >
                  <Icon className="h-6 w-6 sm:h-[22px] sm:w-[22px]" aria-hidden="true" />
                </span>
                <span className="line-clamp-2 w-full text-[11px] font-semibold leading-tight text-foreground sm:text-[13px] sm:font-bold">
                  {category.name}
                </span>
              </button>
            );
          })}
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
