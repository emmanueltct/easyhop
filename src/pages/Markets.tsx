import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import MarketCard from "@/components/home/MarketCard";
import Seo from "@/components/seo/Seo";
import { useMarkets } from "@/hooks/useMarkets";
import { motion } from "framer-motion";

const Markets = () => {
  const { markets, loading } = useMarkets();

  return (
    <div className="min-h-screen bg-background">
      <Seo
        title="Local Markets"
        description="Browse and shop fresh produce from your favourite local markets on SokoFresh."
        path="/markets"
        jsonLd={{
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          name: "Local Markets",
          numberOfItems: markets.length,
        }}
      />
      <Header />
      <main className="container py-8">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <h1 className="text-3xl font-bold text-foreground md:text-4xl">Local Markets</h1>
          <p className="mt-2 text-muted-foreground">Browse and shop from your favorite markets</p>
        </motion.div>

        {loading ? (
          <div className="py-16 text-center text-muted-foreground">Loading markets...</div>
        ) : markets.length === 0 ? (
          <div className="py-16 text-center text-muted-foreground">No markets available yet.</div>
        ) : (
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {markets.map((market, i) => (
              <MarketCard key={market.id} market={market} index={i} />
            ))}
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
};

export default Markets;
