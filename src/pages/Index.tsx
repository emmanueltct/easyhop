import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import HeroSection from "@/components/home/HeroSection";
import CategoriesSection from "@/components/home/CategoriesSection";
import MarketsSection from "@/components/home/MarketsSection";
import FeaturedProducts from "@/components/home/FeaturedProducts";
import HowItWorks from "@/components/home/HowItWorks";
import DynamicSectionsRenderer from "@/components/home/DynamicSectionsRenderer";

const Index = () => (
  <div className="min-h-screen bg-background">
    <Header />
    <main>
      <HeroSection />
      <CategoriesSection />
      <MarketsSection />
      <FeaturedProducts />
      <DynamicSectionsRenderer />
      <HowItWorks />
    </main>
    <Footer />
  </div>
);

export default Index;
