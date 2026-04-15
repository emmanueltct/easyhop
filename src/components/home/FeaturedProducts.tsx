import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { useProducts } from "@/hooks/useProducts";
import ProductCard from "./ProductCard";
import { useAutoSlide } from "@/hooks/useAutoSlide";

const FeaturedProducts = () => {
  const { products, loading } = useProducts();
  const scrollRef = useAutoSlide(products.length, 1500);

  return (
    <section className="container py-12">
      <div className="mb-8 flex items-end justify-between">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
        >
          <h2 className="text-2xl font-bold text-foreground md:text-3xl">Popular Products</h2>
          <p className="mt-1 text-muted-foreground">Best-selling items from local markets</p>
        </motion.div>
        <Link
          to="/products"
          className="hidden items-center gap-1 text-sm font-semibold text-primary transition-colors hover:text-primary/80 sm:flex"
        >
          View All <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      {loading ? (
        <div className="py-12 text-center text-muted-foreground">Loading products...</div>
      ) : products.length === 0 ? (
        <div className="py-12 text-center text-muted-foreground">No products available yet.</div>
      ) : (
        <>
          {/* Mobile: horizontal scroll with auto-slide + manual scroll */}
          <div
            ref={scrollRef}
            className="flex gap-4 overflow-x-auto snap-x snap-mandatory scrollbar-hide pb-2 sm:hidden"
            style={{ WebkitOverflowScrolling: "touch" }}
          >
            {products.slice(0, 12).map((product, i) => (
              <div key={product.id} className="snap-start shrink-0 w-[160px]">
                <ProductCard product={product} index={i} />
              </div>
            ))}
          </div>

          {/* Desktop: grid */}
          <div className="hidden sm:grid gap-4 grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
            {products.slice(0, 12).map((product, i) => (
              <ProductCard key={product.id} product={product} index={i} />
            ))}
          </div>
        </>
      )}
    </section>
  );
};

export default FeaturedProducts;
