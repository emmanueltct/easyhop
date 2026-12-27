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
    <>
    <section className="relative hidden overflow-hidden lg:block">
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

    {/* Mobile / tablet hero — compact promo card with produce photography */}
    <section className="bg-background pt-3 sm:pt-5 lg:hidden">
      <div className="container">
        <motion.div
          className="relative overflow-hidden rounded-[26px] border border-border/70 bg-gradient-to-br from-accent via-background to-accent shadow-soft"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="grid grid-cols-[1.12fr_.88fr] items-stretch">
            <div className="flex flex-col justify-center p-4 pr-2 sm:p-6">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex w-fit items-center gap-1 rounded-full bg-card px-2.5 py-1 text-[9px] font-semibold text-primary shadow-soft sm:text-[11px]">
                  <MapPin className="h-3 w-3" aria-hidden="true" /> Fresh from local markets
                </span>
                {hoursLabel && (
                  <span
                    className={`inline-flex w-fit items-center gap-1 rounded-full px-2.5 py-1 text-[9px] font-semibold shadow-soft sm:text-[11px] ${
                      status.open ? "bg-secondary/20 text-primary" : "bg-destructive/15 text-destructive"
                    }`}
                  >
                    {status.open ? (
                      <Clock className="h-3 w-3" aria-hidden="true" />
                    ) : (
                      <AlertOctagon className="h-3 w-3" aria-hidden="true" />
                    )}
                    <span>{status.open ? `Open · ${hoursLabel}` : `Closed · ${hoursLabel}`}</span>
                  </span>
                )}
              </div>
              <h1 className="mt-2 text-balance text-[21px] font-extrabold leading-[1.05] tracking-tight text-foreground sm:text-[2rem]">
                Your Local Markets,
                <span className="block text-primary">Delivered Fresh</span>
              </h1>
              <p className="mt-1.5 text-[10.5px] leading-snug text-muted-foreground sm:text-sm">
                Shop from Kigali&apos;s best markets — fresh produce, great prices, delivered to your door.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <Link
                  to="/markets"
                  className="inline-flex h-8 w-fit items-center gap-1 rounded-full bg-primary px-3 text-[11px] font-bold text-primary-foreground shadow-soft transition-colors hover:bg-primary/90 sm:h-10 sm:px-4 sm:text-sm"
                >
                  Browse Markets <ArrowRight className="h-3 w-3 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                </Link>
                <Link
                  to="/products"
                  className="inline-flex h-8 w-fit items-center rounded-full border border-primary/20 bg-card px-3 text-[11px] font-bold text-primary shadow-soft transition-colors hover:bg-primary hover:text-primary-foreground sm:h-10 sm:px-4 sm:text-sm"
                >
                  View Products
                </Link>
                <VillageShopCTA />
              </div>
            </div>
            <div className="relative p-2.5 pl-0 sm:p-4 sm:pl-0">
              <div className="relative h-full min-h-[180px] overflow-hidden rounded-[20px] bg-muted sm:min-h-[220px] sm:rounded-[24px]">
                <img
                  src={heroImage}
                  alt="Vibrant local market"
                  loading="eager"
                  {...({ fetchpriority: "high" } as Record<string, string>)}
                  className="h-full w-full object-cover"
                />
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
    </>
  );
};

export default HeroSection;
