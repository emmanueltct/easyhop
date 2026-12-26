import { ShoppingBag } from "lucide-react";
import { useProducts } from "@/hooks/useProducts";
import ProductCard from "./ProductCard";
import SectionHeading from "@/components/shared/SectionHeading";
import ProductGridSkeleton from "@/components/shared/ProductGridSkeleton";
import EmptyState from "@/components/shared/EmptyState";

const FeaturedProducts = () => {
  const { products, loading } = useProducts();

  return (
    <section className="container py-10 sm:py-14">
      <SectionHeading
        kicker="Fresh from the market"
        title="Popular today"
        subtitle="Everyday favorites, picked for you"
        actionLabel="View all"
        actionTo="/products"
      />

      {loading ? (
        <ProductGridSkeleton count={12} />
      ) : products.length === 0 ? (
        <EmptyState
          icon={ShoppingBag}
          title="No products available yet"
          description="Fresh products from local sellers will appear here as soon as they are listed."
        />
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 xl:grid-cols-6">
          {products.slice(0, 12).map((product, i) => (
            <ProductCard key={product.id} product={product} index={i} />
          ))}
        </div>
      )}
    </section>
  );
};

export default FeaturedProducts;
