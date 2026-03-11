import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { markets } from "@/lib/mock-data";
import MarketCard from "./MarketCard";

const MarketsSection = () => (
  <section className="bg-muted/50 py-12">
    <div className="container">
      <div className="mb-8 flex items-end justify-between">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
        >
          <h2 className="text-2xl font-bold text-foreground md:text-3xl">Explore Markets</h2>
          <p className="mt-1 text-muted-foreground">Choose your nearest market for the freshest deals</p>
        </motion.div>
        <Link
          to="/markets"
          className="hidden items-center gap-1 text-sm font-semibold text-primary transition-colors hover:text-primary/80 sm:flex"
        >
          View All <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {markets.map((market, i) => (
          <MarketCard key={market.id} market={market} index={i} />
        ))}
      </div>
    </div>
  </section>
);

export default MarketsSection;
