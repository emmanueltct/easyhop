import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { useCategories } from "@/hooks/useProducts";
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
  const goTo = (id: string) => navigate(`/products?category=${encodeURIComponent(id)}`);

  if (loading) {
    return (
      <section className="container py-10 sm:py-12" aria-hidden="true">
        <div className="mb-6 hidden h-8 w-56 animate-pulse rounded-full bg-muted sm:block sm:mb-8" />
        <div className="-mx-4 flex gap-3 overflow-hidden px-4 sm:mx-0 sm:grid sm:grid-cols-4 sm:gap-3 lg:grid-cols-8">
          {Array.from({ length: 8 }).map((_, index) => (
            <div key={index} className="flex w-[4.6rem] shrink-0 flex-col items-center gap-2 sm:w-auto">
              <div className="h-14 w-14 animate-pulse rounded-full bg-muted" />
              <div className="h-3 w-14 animate-pulse rounded-full bg-muted" />
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (categories.length === 0) return null;

  return (
    <section className="container pb-2 pt-4 sm:py-10 md:py-12" id="categories">
      <motion.h2
        className="mb-6 hidden text-2xl font-bold tracking-tight text-foreground sm:mb-8 sm:block md:text-3xl"
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
      >
        Shop by Category
      </motion.h2>

      {/* Mobile: circular icon rail */}
      <div
        className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 scrollbar-none sm:hidden"
        style={{ WebkitOverflowScrolling: "touch" }}
      >
        {categories.map((category, index) => {
          const Icon = getCategoryIcon(category.name);
          return (
            <button
              key={category.id}
              type="button"
              className="group flex w-[4.6rem] shrink-0 snap-start flex-col items-center gap-2 text-center"
              onClick={() => goTo(category.id)}
            >
              <span
                className={cn(
                  "flex h-14 w-14 items-center justify-center rounded-full transition-transform duration-200 group-hover:scale-105",
                  categoryTones[index % categoryTones.length],
                )}
              >
                <Icon className="h-6 w-6" aria-hidden="true" />
              </span>
              <span className="line-clamp-2 w-full text-[11px] font-semibold leading-tight text-foreground">
                {category.name}
              </span>
            </button>
          );
        })}
      </div>

      {/* Desktop: classic emoji category cards */}
      <div className="hidden grid-cols-4 gap-3 sm:grid lg:grid-cols-8">
        {categories.map((cat, i) => (
          <motion.button
            key={cat.id}
            type="button"
            className="flex flex-col items-center gap-2 rounded-2xl border border-border/70 bg-card p-4 shadow-soft transition-all hover:-translate-y-1 hover:border-primary/30 hover:shadow-card"
            initial={{ opacity: 0, scale: 0.95 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.3, delay: i * 0.04 }}
            onClick={() => goTo(cat.id)}
          >
            <span className="font-emoji text-3xl" aria-hidden="true">{cat.icon}</span>
            <span className="text-center text-xs font-semibold text-card-foreground">{cat.name}</span>
          </motion.button>
        ))}
      </div>
    </section>
  );
};

export default CategoriesSection;
