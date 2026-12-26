import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import MarketCard from "@/components/home/MarketCard";
import Seo from "@/components/seo/Seo";
import PageIntro from "@/components/shared/PageIntro";
import EmptyState from "@/components/shared/EmptyState";
import { useMarkets } from "@/hooks/useMarkets";
import { motion } from "framer-motion";
import { Store } from "lucide-react";

const Markets = () => {
  const { markets, loading } = useMarkets();

  return (
    <div className="min-h-screen bg-background pb-20 md:pb-0">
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
      <main className="container py-6 sm:py-8">
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
          <PageIntro
            eyebrow="Shop near you"
            title="Local markets"
            description="Browse and shop from your favorite markets across Rwanda, with fresh picks from trusted local sellers."
            icon={Store}
          />
        </motion.div>

        {loading ? (
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="overflow-hidden rounded-3xl border border-border/70 bg-card shadow-soft">
                <div className="h-44 animate-pulse bg-muted sm:h-48" />
                <div className="space-y-2.5 p-5">
                  <div className="h-5 w-1/2 animate-pulse rounded-full bg-muted" />
                  <div className="h-3.5 w-full animate-pulse rounded-full bg-muted" />
                  <div className="h-3.5 w-2/3 animate-pulse rounded-full bg-muted" />
                </div>
              </div>
            ))}
          </div>
        ) : markets.length === 0 ? (
          <EmptyState
            className="mt-6"
            icon={Store}
            title="No markets available yet"
            description="New markets will appear here as soon as they open on SokoFresh."
          />
        ) : (
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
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
