import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, Bike, Sprout, Store } from "lucide-react";
import heroProduce from "@/assets/hero-produce.jpg";
import promoProduce from "@/assets/promo-produce.jpg";
import marketKimironko from "@/assets/market-kimironko.jpg";
import featureDelivery from "@/assets/feature-delivery.jpg";
import { useProducts } from "@/hooks/useProducts";
import { useShopStatus } from "@/hooks/useShopStatus";
import ProductCard from "./ProductCard";

const heroFeatures = [
  {
    icon: Sprout,
    title: "Peak freshness",
    description: "Hand-picked at the right time and packed the same morning.",
    image: promoProduce,
  },
  {
    icon: Store,
    title: "Local market picks",
    description: "Trusted vendors from Kimironko, Nyabugogo and nearby markets.",
    image: marketKimironko,
  },
  {
    icon: Bike,
    title: "Doorstep delivery",
    description: "Bike couriers bring your order fresh to your door.",
    image: featureDelivery,
  },
];

const HeroSection = () => {
  const { status } = useShopStatus();
  const { products, loading: productsLoading } = useProducts();

  const heroProducts: typeof products = [];
  {
    const seenCategories = new Set<string>();
    for (const product of products) {
      if (heroProducts.length >= 4) break;
      const hasActiveListing = product.marketPrices.some(
        (mp) => mp.status === "active" && !mp.closed && mp.variations.length > 0,
      );
      const categoryKey = product.categoryId || product.category;
      if (!hasActiveListing || seenCategories.has(categoryKey)) continue;
      seenCategories.add(categoryKey);
      heroProducts.push(product);
    }
  }

  return (
    <>
      {/* Desktop hero — full-bleed editorial banner with overlapping product picks */}
      <section className="relative hidden lg:block">
        <div className="relative min-h-[620px] overflow-hidden">
          <img
            src={heroProduce}
            alt="A colorful selection of fresh produce at a local market"
            {...({ fetchpriority: "high" } as Record<string, string>)}
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-background via-background/90 to-background/0" aria-hidden="true" />
          <div className="absolute inset-0 bg-gradient-to-t from-background/35 via-transparent to-transparent" aria-hidden="true" />

          <div className="container relative z-10 flex min-h-[620px] items-center pb-44 pt-12">
            <motion.div
              className="max-w-[560px]"
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            >
              <span className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.24em] text-primary">
                <span className="h-1.5 w-1.5 rounded-full bg-secondary" aria-hidden="true" />
                Handpicked · Local · Always fresh
              </span>
              <h1 className="mt-5 font-serif text-[clamp(3.2rem,4.9vw,4.7rem)] font-medium leading-[1.0] tracking-[-0.02em] text-foreground">
                Fresh from the market.
                <span className="mt-1 block text-primary">Naturally yours.</span>
              </h1>
              <p className="mt-5 max-w-md text-pretty text-base leading-relaxed text-muted-foreground">
                Hand-picked produce from Kigali&apos;s local markets — ordered in minutes, packed fresh and delivered to your door the same day.
              </p>
              <div className="mt-7 flex items-center gap-4">
                <Link
                  to="/products"
                  className="inline-flex h-[52px] items-center gap-2 rounded-xl bg-primary px-7 text-[13px] font-bold uppercase tracking-[0.1em] text-primary-foreground shadow-soft transition-colors hover:bg-primary/90"
                >
                  Shop all products <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                {status.settings && status.open && (
                  <span className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground">
                    <span className="h-2 w-2 rounded-full bg-secondary" aria-hidden="true" /> Taking orders now
                  </span>
                )}
              </div>
            </motion.div>
          </div>
        </div>

        {/* Product picks overlapping the hero */}
        <div className="container relative z-20 -mt-36">
          {productsLoading ? (
            <div className="grid grid-cols-4 gap-5" aria-hidden="true">
              {Array.from({ length: 4 }).map((_, index) => (
                <div key={index} className="h-[380px] animate-pulse rounded-[22px] border border-border/70 bg-card" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-4 gap-5">
              {heroProducts.map((product, index) => (
                <ProductCard key={product.id} product={product} index={index} />
              ))}
            </div>
          )}
        </div>

        {/* Feature strip */}
        <div className="container pb-2 pt-10">
          <div className="grid grid-cols-3 gap-5">
            {heroFeatures.map((feature) => (
              <div
                key={feature.title}
                className="flex min-h-[150px] items-stretch gap-4 overflow-hidden rounded-[22px] border border-border/70 bg-card p-4 shadow-soft"
              >
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-accent text-primary">
                    <feature.icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <h2 className="mt-3 text-[15px] font-bold leading-tight text-foreground">{feature.title}</h2>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{feature.description}</p>
                </div>
                <div className="w-[42%] shrink-0 overflow-hidden rounded-2xl bg-muted">
                  <img src={feature.image} alt={feature.title} loading="lazy" className="h-full w-full object-cover" />
                </div>
              </div>
            ))}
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
