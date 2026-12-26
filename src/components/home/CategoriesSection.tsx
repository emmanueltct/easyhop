import { useNavigate } from "react-router-dom";
import {
  Apple, Cookie, CupSoda, Egg, Fish, Salad, Sprout, Wheat, ShoppingBasket,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useCategories } from "@/hooks/useProducts";
import SectionHeading from "@/components/shared/SectionHeading";
import { cn } from "@/lib/utils";

const iconRules: Array<[RegExp, LucideIcon]> = [
  [/fruit/i, Apple],
  [/veg|green|salad/i, Sprout],
  [/dairy|egg|milk/i, Egg],
  [/meat|fish|protein|chicken/i, Fish],
  [/grain|cereal|rice|flour/i, Wheat],
  [/drink|bever|juice|water/i, CupSoda],
  [/snack|bakery|biscuit/i, Cookie],
  [/pantry|spice|oil|sauce/i, Salad],
];

const iconFor = (name: string) => iconRules.find(([pattern]) => pattern.test(name))?.[1] || ShoppingBasket;

const categoryTones = [
  "bg-brand-citrus/20 text-brand-ink",
  "bg-accent text-primary",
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
        subtitle="Find everything your kitchen needs, sorted the way you shop."
        actionLabel="All categories"
        actionTo="/products"
      />

      {loading ? (
        <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5 sm:gap-3 lg:grid-cols-7 xl:grid-cols-9" aria-hidden="true">
          {Array.from({ length: 9 }).map((_, index) => (
            <div key={index} className="flex flex-col items-center gap-2.5 rounded-2xl border border-border/70 bg-card px-3 py-4">
              <div className="h-12 w-12 animate-pulse rounded-2xl bg-muted sm:h-[52px] sm:w-[52px]" />
              <div className="h-3 w-16 animate-pulse rounded-full bg-muted" />
            </div>
          ))}
        </div>
      ) : categories.length ? (
        <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5 sm:gap-3 lg:grid-cols-7 xl:grid-cols-9">
          {categories.map((category, index) => {
            const Icon = iconFor(category.name);
            return (
              <button
                key={category.id}
                type="button"
                className="group flex flex-col items-center gap-2.5 rounded-2xl border border-border/70 bg-card px-2.5 py-4 text-center shadow-soft transition-all duration-200 hover:-translate-y-1 hover:border-primary/25 hover:shadow-card"
                onClick={() => navigate(`/products?category=${encodeURIComponent(category.id)}`)}
              >
                <span
                  className={cn(
                    "flex h-12 w-12 items-center justify-center rounded-2xl transition-transform duration-200 group-hover:scale-105 sm:h-[52px] sm:w-[52px]",
                    categoryTones[index % categoryTones.length],
                  )}
                >
                  <Icon className="h-[22px] w-[22px]" aria-hidden="true" />
                </span>
                <span className="line-clamp-2 text-xs font-bold leading-tight text-foreground sm:text-[13px]">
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
