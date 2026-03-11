import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { products } from "@/lib/mock-data";
import ProductCard from "./ProductCard";

const FeaturedProducts = () => (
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

    <div className="grid gap-4 grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
      {products.map((product, i) => (
        <ProductCard key={product.id} product={product} index={i} />
      ))}
    </div>
  </section>
);

export default FeaturedProducts;
