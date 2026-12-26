import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { useProducts } from "@/hooks/useProducts";
import ProductCard from "./ProductCard";

const FeaturedProducts = () => {
  const { products, loading } = useProducts();

  return (
    <section className="container soko-products-section">
      <div className="soko-section-heading">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
        >
          <span className="soko-kicker">FRESH FROM THE MARKET</span>
          <h2>Popular today</h2>
          <p>Everyday favorites, picked for you</p>
        </motion.div>
        <Link
          to="/products"
          className="soko-text-link"
        >
          View All <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      {loading ? (
        <div className="py-12 text-center text-muted-foreground">Loading products...</div>
      ) : products.length === 0 ? (
        <div className="py-12 text-center text-muted-foreground">No products available yet.</div>
      ) : (
        <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
          {products.slice(0, 12).map((product, i) => (
            <ProductCard key={product.id} product={product} index={i} />
          ))}
        </div>
      )}
    </section>
  );
};

export default FeaturedProducts;
