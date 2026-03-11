import Header from "@/components/layout/Header";
import MobileNav from "@/components/layout/MobileNav";
import Footer from "@/components/layout/Footer";
import MarketCard from "@/components/home/MarketCard";
import { markets } from "@/lib/mock-data";
import { motion } from "framer-motion";

const Markets = () => (
  <div className="min-h-screen bg-background">
    <Header />
    <main className="container py-8">
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
        <h1 className="text-3xl font-bold text-foreground md:text-4xl">Local Markets</h1>
        <p className="mt-2 text-muted-foreground">Browse and shop from your favorite markets</p>
      </motion.div>

      <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {markets.map((market, i) => (
          <MarketCard key={market.id} market={market} index={i} />
        ))}
      </div>
    </main>
    <Footer />
    <MobileNav />
  </div>
);

export default Markets;
