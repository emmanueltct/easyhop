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
  <div className="min-h-screen bg-background pb-20 md:pb-0">
    <Seo
      title="SokoFresh — Fresh groceries from Rwanda's local markets"
      description="Shop fresh produce, meat and groceries from Rwanda's local markets. Convenient delivery, clear prices and trusted local sellers."
      path="/"
      jsonLd={{ "@context": "https://schema.org", "@type": "WebSite", name: "SokoFresh", url: "https://sokofresh.rw" }}
    />
    <Header />
    <main>
      <HeroSection />
      <CategoriesSection />
      <PromotionsSection />
      <FeaturedProducts />
      <MarketsSection />
      <DynamicSectionsRenderer />
      <HowItWorks />
    </main>
    <Footer />
  </div>
);

export default Index;
