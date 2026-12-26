import { ArrowRight } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useCategories } from "@/hooks/useProducts";

const categoryColors = ["#f4efe3", "#e9f3e8", "#fbefeb", "#eaf3f5", "#f5f1e6", "#edf3e9", "#f5ece5", "#eff1e8"];

const CategoriesSection = () => {
  const navigate = useNavigate();
  const { categories, loading } = useCategories();

  return (
    <section className="container soko-section soko-category-section" id="categories">
      <div className="soko-section-heading">
        <div><span className="soko-kicker">GOODNESS IN EVERY AISLE</span><h2>Shop by category</h2><p>Find everything your kitchen needs</p></div>
        <Link to="/products" className="soko-text-link">All categories <ArrowRight size={16} /></Link>
      </div>
      {loading ? <div className="soko-category-loading" /> : categories.length ? (
        <div className="soko-category-rail">
          {categories.map((category, index) => (
            <button className="soko-category-card" key={category.id} onClick={() => navigate(`/products?category=${encodeURIComponent(category.id)}`)}>
              <span className="soko-category-art" style={{ backgroundColor: categoryColors[index % categoryColors.length] }}>{category.icon || "🥬"}</span>
              <span className="soko-category-name">{category.name}</span>
              <span className="soko-category-arrow"><ArrowRight size={14} /></span>
            </button>
          ))}
        </div>
      ) : <p className="py-8 text-sm text-muted-foreground">Categories will appear here as they become available.</p>}
    </section>
  );
};

export default CategoriesSection;
