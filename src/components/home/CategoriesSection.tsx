import { motion } from "framer-motion";
import { useCategories } from "@/hooks/useProducts";
import { useRef, useEffect, useState } from "react";

const CategoriesSection = () => {
  const { categories, loading } = useCategories();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 640);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  // Auto-slide on mobile
  useEffect(() => {
    if (!isMobile || !scrollRef.current || categories.length === 0) return;
    const el = scrollRef.current;
    let scrollPos = 0;
    const interval = setInterval(() => {
      scrollPos += 1;
      if (scrollPos >= el.scrollWidth - el.clientWidth) scrollPos = 0;
      el.scrollTo({ left: scrollPos, behavior: "smooth" });
    }, 50);
    return () => clearInterval(interval);
  }, [isMobile, categories]);

  if (loading) return null;

  return (
    <section className="container py-12">
      <motion.h2
        className="mb-8 text-2xl font-bold text-foreground md:text-3xl"
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
      >
        Shop by Category
      </motion.h2>

      {/* Mobile: horizontal scroll */}
      <div
        ref={scrollRef}
        className="flex gap-3 overflow-x-auto snap-x snap-mandatory scrollbar-hide pb-2 sm:hidden"
        style={{ WebkitOverflowScrolling: "touch" }}
      >
        {categories.map((cat, i) => (
          <motion.button
            key={cat.id}
            className="flex flex-col items-center gap-2 rounded-2xl border bg-card p-4 transition-all hover:shadow-card-hover hover:border-primary/30 snap-start shrink-0 min-w-[90px]"
            initial={{ opacity: 0, scale: 0.9 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.3, delay: i * 0.05 }}
            whileHover={{ y: -4 }}
          >
            <span className="text-3xl">{cat.icon}</span>
            <span className="text-xs font-semibold text-card-foreground whitespace-nowrap">{cat.name}</span>
          </motion.button>
        ))}
      </div>

      {/* Desktop: grid */}
      <div className="hidden sm:grid grid-cols-4 gap-3 lg:grid-cols-8">
        {categories.map((cat, i) => (
          <motion.button
            key={cat.id}
            className="flex flex-col items-center gap-2 rounded-2xl border bg-card p-4 transition-all hover:shadow-card-hover hover:border-primary/30"
            initial={{ opacity: 0, scale: 0.9 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.3, delay: i * 0.05 }}
            whileHover={{ y: -4 }}
          >
            <span className="text-3xl">{cat.icon}</span>
            <span className="text-xs font-semibold text-card-foreground">{cat.name}</span>
          </motion.button>
        ))}
      </div>
    </section>
  );
};

export default CategoriesSection;
