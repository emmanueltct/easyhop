import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { useCategories } from "@/hooks/useProducts";
import { useAutoSlide } from "@/hooks/useAutoSlide";

const CategoriesSection = () => {
  const navigate = useNavigate();
  const { categories, loading } = useCategories();
  const scrollRef = useAutoSlide(categories.length, 3500);
  const loopedCategories = [...categories, ...categories];
  const goTo = (id: string) => navigate(`/products?category=${encodeURIComponent(id)}`);

  if (loading) {
    return (
      <section className="container py-10 sm:py-12" aria-hidden="true">
        <div className="mb-6 hidden h-8 w-56 animate-pulse rounded-full bg-muted sm:block sm:mb-8" />
        <div className="-mx-4 flex gap-3 overflow-hidden px-4 sm:mx-0 sm:grid sm:grid-cols-4 sm:gap-3 lg:grid-cols-8">
          {Array.from({ length: 8 }).map((_, index) => (
            <div
              key={index}
              className="flex min-h-[76px] min-w-[68px] shrink-0 flex-col items-center justify-center gap-1 rounded-xl border border-border/70 bg-card p-2.5 sm:min-h-0 sm:min-w-0 sm:rounded-2xl sm:p-4"
            >
              <div className="h-5 w-5 animate-pulse rounded-full bg-muted sm:h-8 sm:w-8" />
              <div className="h-2.5 w-10 animate-pulse rounded-full bg-muted sm:h-3 sm:w-16" />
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

      {/* Mobile: auto-sliding rail with the same emoji category cards as desktop */}
      <div
        ref={scrollRef}
        className="-mx-4 flex snap-x snap-mandatory gap-2 overflow-x-auto px-4 pb-2 scrollbar-none sm:hidden"
        style={{ WebkitOverflowScrolling: "touch" }}
      >
        {loopedCategories.map((cat, i) => {
          const isLoopCopy = i >= categories.length;
          return (
            <button
              key={`${cat.id}-${isLoopCopy ? "loop" : "original"}`}
              type="button"
              tabIndex={isLoopCopy ? -1 : undefined}
              className="flex min-h-[76px] min-w-[68px] shrink-0 snap-start flex-col items-center justify-center gap-1 rounded-xl border border-border/70 bg-card p-2.5 shadow-soft transition-all active:scale-95"
              onClick={() => goTo(cat.id)}
            >
              <span className="font-emoji text-xl" aria-hidden="true">{cat.icon}</span>
              <span className="line-clamp-2 text-center text-[10px] font-semibold leading-tight text-card-foreground">
                {cat.name}
              </span>
            </button>
          );
        })}
      </div>

      {/* Desktop: emoji category card grid */}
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
