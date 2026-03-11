import Header from "@/components/layout/Header";
import MobileNav from "@/components/layout/MobileNav";
import Footer from "@/components/layout/Footer";
import HeroSection from "@/components/home/HeroSection";
import CategoriesSection from "@/components/home/CategoriesSection";
import MarketsSection from "@/components/home/MarketsSection";
import FeaturedProducts from "@/components/home/FeaturedProducts";
import HowItWorks from "@/components/home/HowItWorks";

const Index = () => (
  <div className="min-h-screen bg-background">
    <Header />
    <main>
      <HeroSection />
      <CategoriesSection />
      <MarketsSection />
      <FeaturedProducts />
      <HowItWorks />
    </main>
    <Footer />
    <MobileNav />
  </div>
);

export default Index;
