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
        <div className="mb-6 h-8 w-56 animate-pulse rounded-full bg-muted sm:mb-8" />
        <div className="grid grid-cols-4 gap-3 lg:grid-cols-8">
          {Array.from({ length: 8 }).map((_, index) => (
            <div key={index} className="flex flex-col items-center gap-2 rounded-2xl border border-border/70 bg-card p-4">
              <div className="h-8 w-8 animate-pulse rounded-full bg-muted" />
              <div className="h-3 w-16 animate-pulse rounded-full bg-muted" />
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (categories.length === 0) return null;

  return (
    <section className="container py-10 sm:py-12" id="categories">
      <motion.h2
        className="mb-6 text-2xl font-bold tracking-tight text-foreground sm:mb-8 md:text-3xl"
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
      >
        Shop by Category
      </motion.h2>

      {/* Mobile: swipeable auto-sliding rail */}
      <div
        ref={scrollRef}
        className="-mx-4 flex gap-3 overflow-x-auto snap-x snap-mandatory scrollbar-hide px-4 pb-2 sm:mx-0 sm:hidden"
        style={{ WebkitOverflowScrolling: "touch" }}
      >
        {loopedCategories.map((cat, i) => (
          <button
            key={`${cat.id}-${i < categories.length ? "original" : "loop"}`}
            type="button"
            className="flex min-w-[90px] shrink-0 snap-start flex-col items-center gap-2 rounded-2xl border border-border/70 bg-card p-4 shadow-soft transition-all hover:-translate-y-1 hover:border-primary/30 hover:shadow-card"
            onClick={() => goTo(cat.id)}
          >
            <span className="font-emoji text-3xl" aria-hidden="true">{cat.icon}</span>
            <span className="whitespace-nowrap text-xs font-semibold text-card-foreground">{cat.name}</span>
          </button>
        ))}
      </div>

      {/* Desktop: grid */}
      <div className="hidden sm:grid grid-cols-4 gap-3 lg:grid-cols-8">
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
