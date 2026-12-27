import { motion } from "framer-motion";
import { ArrowRight, Clock, AlertOctagon, MapPin } from "lucide-react";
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
        <div className="absolute inset-0 bg-gradient-to-r from-foreground/90 via-foreground/70 to-foreground/40" aria-hidden="true" />
      </div>

      <div className="container relative z-10 py-14 sm:py-20 md:py-32">
        <div className="max-w-2xl">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="flex flex-wrap items-center gap-2"
          >
            <span className="inline-flex items-center gap-2 rounded-full bg-brand-citrus/20 px-3.5 py-1.5 text-xs font-medium text-brand-citrus ring-1 ring-brand-citrus/30 backdrop-blur-sm sm:px-4 sm:text-sm">
              <MapPin className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" /> Fresh from local markets
            </span>
            {hoursLabel && (
              <span
                className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold backdrop-blur-sm ring-1 sm:px-4 sm:text-sm ${
                  status.open
                    ? "bg-secondary/25 text-primary-foreground ring-secondary/40"
                    : "bg-destructive/30 text-destructive-foreground ring-destructive/50"
                }`}
              >
                {status.open ? <Clock className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" /> : <AlertOctagon className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />}
                <span>{status.open ? `Open · ${hoursLabel}` : `Closed · ${hoursLabel}`}</span>
              </span>
            )}
          </motion.div>

          <motion.h1
            className="mt-4 text-3xl font-extrabold leading-tight tracking-tight text-primary-foreground sm:text-4xl md:text-6xl"
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.15 }}
          >
            Your Local Markets,
            <span className="block text-brand-citrus">Delivered Fresh</span>
          </motion.h1>

          <motion.p
            className="mt-4 max-w-xl text-base text-primary-foreground/80 sm:mt-6 sm:text-lg md:text-xl"
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.3 }}
          >
            Shop from Kigali&apos;s best markets — fresh produce, great prices, delivered to your door.
          </motion.p>

          <motion.div
            className="mt-7 flex flex-wrap gap-3 sm:mt-8 sm:gap-4"
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.45 }}
          >
            <Button
              asChild
              size="lg"
              className="h-12 rounded-xl bg-brand-citrus px-6 text-sm font-semibold text-brand-ink shadow-soft hover:bg-brand-citrus/90 sm:px-8 sm:text-base"
            >
              <Link to="/markets">
                Browse Markets <ArrowRight className="ml-1 h-4 w-4 sm:ml-2 sm:h-5 sm:w-5" aria-hidden="true" />
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              size="lg"
              className="h-12 rounded-xl border-white/50 bg-white/90 px-6 text-sm font-semibold text-foreground shadow-sm hover:bg-white hover:text-foreground sm:px-8 sm:text-base"
            >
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
