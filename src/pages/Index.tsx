import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import HeroSection from "@/components/home/HeroSection";
import CategoriesSection from "@/components/home/CategoriesSection";
import MarketsSection from "@/components/home/MarketsSection";
import FeaturedProducts from "@/components/home/FeaturedProducts";
import HowItWorks from "@/components/home/HowItWorks";
import DynamicSectionsRenderer from "@/components/home/DynamicSectionsRenderer";
import PromotionsSection from "@/components/home/PromotionsSection";
import Seo from "@/components/seo/Seo";

const Index = () => (
  <div className="min-h-screen bg-background">
    <Seo
      title="SokoFresh — Fresh food from your local markets"
      description="Shop fresh produce, meat and groceries from Kigali's local markets. Fast delivery, transparent prices and trusted vendors."
      path="/"
      jsonLd={{
        "@context": "https://schema.org",
        "@type": "WebSite",
        name: "SokoFresh",
        url: "https://easyhop.lovable.app",
      }}
    />
    <Header />
    <main>
      <HeroSection />
      <PromotionsSection />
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
