import { motion } from "framer-motion";
import { ArrowRight, Clock, AlertOctagon, MapPin } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import heroImage from "@/assets/hero-market.jpg";
import heroProduce from "@/assets/hero-produce.jpg";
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
          <div className="grid min-h-[186px] grid-cols-[1.08fr_.92fr] items-stretch sm:min-h-[236px]">
            <div className="flex flex-col justify-center p-4 pr-2 sm:p-6">
              <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-card px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.14em] text-primary shadow-soft">
                <span className="h-1.5 w-1.5 rounded-full bg-secondary" aria-hidden="true" /> 100% Fresh
              </span>
              <h1 className="mt-2 text-balance text-[23px] font-extrabold leading-[1.08] tracking-tight text-foreground sm:text-[2rem]">
                Farm fresh
                <span className="block text-primary">groceries</span>
              </h1>
              <p className="mt-1.5 max-w-[185px] text-[11px] leading-snug text-muted-foreground sm:max-w-xs sm:text-sm">
                Straight from local markets to your door.
              </p>
              <Link
                to="/products"
                className="mt-3 inline-flex h-9 w-fit items-center gap-1.5 rounded-full bg-primary px-4 text-[11px] font-bold text-primary-foreground shadow-soft transition-colors hover:bg-primary/90 sm:h-11 sm:px-5 sm:text-sm"
              >
                Shop now <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
            <div className="relative p-2.5 pl-0 sm:p-4 sm:pl-0">
              <div className="relative h-full min-h-[160px] overflow-hidden rounded-[20px] bg-muted sm:min-h-[200px] sm:rounded-[24px]">
                <img
                  src={heroProduce}
                  alt="Fresh produce at a local market"
                  loading="eager"
                  {...({ fetchpriority: "high" } as Record<string, string>)}
                  className="h-full w-full object-cover"
                />
                <span className="absolute left-2 top-2 rounded-full bg-background/90 px-2 py-0.5 text-[9px] font-bold text-primary backdrop-blur">
                  Fresh today
                </span>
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
