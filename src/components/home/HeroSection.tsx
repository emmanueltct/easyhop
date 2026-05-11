import { motion } from "framer-motion";
import { ArrowRight, MapPin, Clock, AlertOctagon } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import heroImage from "@/assets/hero-market.jpg";
import VillageShopCTA from "./VillageShopCTA";
import { useShopStatus } from "@/hooks/useShopStatus";

const HeroSection = () => {
  const { status } = useShopStatus();

  const hoursLabel = status.settings
    ? status.reason === "emergency"
      ? "Temporarily closed"
      : status.settings.is_open_24h
      ? "Open 24/7"
      : `${status.settings.opening_time.slice(0, 5)} – ${status.settings.closing_time.slice(0, 5)}`
    : "";

  return (
  <section className="relative overflow-hidden">
    {/* Background image */}
    <div className="absolute inset-0">
      <img src={heroImage} alt="Vibrant local market" className="h-full w-full object-cover" />
      <div className="absolute inset-0 bg-gradient-to-r from-foreground/90 via-foreground/70 to-foreground/40" />
    </div>

    <div className="container relative z-10 py-20 md:py-32">
      <div className="max-w-2xl">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="flex flex-wrap items-center gap-2"
        >
          <span className="inline-flex items-center gap-2 rounded-full bg-accent/20 px-4 py-1.5 text-sm font-medium text-accent">
            <MapPin className="h-4 w-4" /> Fresh from local markets
          </span>
          {hoursLabel && (
            <span
              className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-semibold backdrop-blur ${
                status.open
                  ? "bg-emerald-500/20 text-emerald-100 ring-1 ring-emerald-300/40"
                  : "bg-destructive/30 text-destructive-foreground ring-1 ring-destructive/50"
              }`}
            >
              {status.open ? <Clock className="h-4 w-4" /> : <AlertOctagon className="h-4 w-4" />}
              <span>{status.open ? `Open · ${hoursLabel}` : `Closed · ${hoursLabel}`}</span>
            </span>
          )}
        </motion.div>

        <motion.h1
          className="mt-4 text-4xl font-extrabold leading-tight text-primary-foreground md:text-6xl"
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.15 }}
        >
          Your Local Markets,{" "}
          <span className="text-accent">Delivered Fresh</span>
        </motion.h1>

        <motion.p
          className="mt-6 text-lg text-primary-foreground/80 md:text-xl"
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.3 }}
        >
          Shop from Kigali's best markets — fresh produce, great prices, delivered to your door.
        </motion.p>

        <motion.div
          className="mt-8 flex flex-wrap gap-4"
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.45 }}
        >
          <Button asChild size="lg" className="rounded-xl bg-accent text-accent-foreground hover:bg-accent/90 text-base font-semibold px-8">
            <Link to="/markets">
              Browse Markets <ArrowRight className="ml-2 h-5 w-5" />
            </Link>
          </Button>
          <Button asChild variant="outline" size="lg" className="rounded-xl border-white/50 bg-white/90 text-black hover:bg-white hover:text-black font-semibold text-base px-8 shadow-sm">
            <Link to="/products">View Products</Link>
          </Button>
          <VillageShopCTA />
        </motion.div>
      </div>
    </div>
  </section>
  );
};

export default HeroSection;
