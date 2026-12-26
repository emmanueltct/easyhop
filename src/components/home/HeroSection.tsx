import { ArrowRight, Clock, MapPin, Search, ShieldCheck, Sparkles, Truck } from "lucide-react";
import { useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import heroImage from "@/assets/hero-market.jpg";
import { useShopStatus } from "@/hooks/useShopStatus";
import { Button } from "@/components/ui/button";

const HeroSection = () => {
  const { status } = useShopStatus();
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    navigate(`/products${query.trim() ? `?q=${encodeURIComponent(query.trim())}` : ""}`);
  };

  return (
    <section className="bg-background pt-4 sm:pt-6">
      <div className="container">
        <div className="relative overflow-hidden rounded-[1.75rem] border border-border/70 bg-card shadow-card sm:rounded-[2rem]">
          <div className="grid grid-cols-1 items-center gap-8 p-5 sm:p-8 lg:grid-cols-[1.02fr_.98fr] lg:gap-12 lg:p-12">
            <motion.div
              className="relative z-10 min-w-0"
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            >
              <span className="inline-flex items-center gap-2 rounded-full border border-primary/15 bg-accent px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.1em] text-primary sm:text-[11px] sm:tracking-[0.16em]">
                <span className="h-2 w-2 shrink-0 rounded-full bg-secondary" aria-hidden="true" />
                Fresher • Cheaper • Closer to you
              </span>

              <h1 className="mt-4 text-balance text-[2.4rem] font-extrabold leading-[1.03] tracking-[-0.03em] text-foreground sm:text-5xl lg:text-[3.55rem]">
                Good food.
                <br />
                <span className="text-primary">Good mood.</span>
              </h1>

              <p className="mt-4 max-w-lg text-pretty text-[15px] leading-relaxed text-muted-foreground sm:text-base">
                Fresh groceries from your favourite local markets, delivered to your door. Shop local, save time, and bring home the best of the market.
              </p>

              <form
                className="mt-6 flex h-14 max-w-xl items-center gap-2 rounded-2xl border border-border bg-card p-1.5 pl-4 shadow-soft transition-all focus-within:border-primary/40 focus-within:ring-4 focus-within:ring-primary/10"
                onSubmit={submitSearch}
              >
                <Search size={19} className="shrink-0 text-primary" aria-hidden="true" />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="What are you looking for?"
                  aria-label="Search products"
                  className="min-w-0 flex-1 bg-transparent text-[15px] text-foreground outline-none placeholder:text-muted-foreground"
                />
                <button
                  type="submit"
                  aria-label="Search"
                  className="flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition-all hover:bg-primary/90 active:scale-[0.98]"
                >
                  <span className="hidden sm:inline">Search</span>
                  <ArrowRight size={17} aria-hidden="true" />
                </button>
              </form>

              <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
                <span className="inline-flex items-center gap-2"><Truck size={16} className="text-secondary" aria-hidden="true" /> Convenient delivery</span>
                <span className="inline-flex items-center gap-2"><ShieldCheck size={16} className="text-secondary" aria-hidden="true" /> Trusted local sellers</span>
                {status.settings && (
                  <span className="inline-flex items-center gap-2">
                    <span className={`h-2 w-2 rounded-full ${status.open ? "bg-secondary" : "bg-destructive"}`} aria-hidden="true" />
                    <Clock size={15} aria-hidden="true" /> {status.open ? "Taking orders now" : "Ordering currently unavailable"}
                  </span>
                )}
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Button asChild size="lg" className="rounded-2xl">
                  <Link to="/products">
                    <Sparkles className="h-4 w-4" aria-hidden="true" /> Shop all products
                  </Link>
                </Button>
                <Link
                  to="/markets"
                  className="inline-flex items-center gap-2 rounded-2xl border border-border bg-card px-5 py-3 text-sm font-semibold text-foreground shadow-soft transition-colors hover:border-primary/30 hover:bg-accent"
                >
                  <MapPin className="h-4 w-4 text-primary" aria-hidden="true" /> Explore markets
                </Link>
              </div>
            </motion.div>

            <motion.div
              className="relative min-w-0"
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.6, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="relative overflow-hidden rounded-[1.5rem] border border-border/70 shadow-lift">
                <img
                  src={heroImage}
                  alt="A colorful selection of fresh produce at a local market"
                  {...({ fetchpriority: "high" } as Record<string, string>)}
                  className="h-[250px] w-full object-cover sm:h-[340px] lg:h-[430px]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-brand-ink/65 via-brand-ink/5 to-transparent" aria-hidden="true" />

                <span className="absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-background/90 px-3 py-1.5 text-xs font-semibold text-primary shadow-soft backdrop-blur">
                  <span className="h-1.5 w-1.5 rounded-full bg-secondary" aria-hidden="true" /> Fresh every day
                </span>

                <div className="absolute inset-x-4 bottom-4 flex items-center justify-between gap-3 rounded-2xl border border-border/70 bg-background/90 p-3 shadow-lift backdrop-blur">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent text-primary">
                      <MapPin size={18} aria-hidden="true" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-bold text-foreground">From our markets</span>
                      <span className="block truncate text-xs text-muted-foreground">Freshness you can taste</span>
                    </span>
                  </div>
                  <span className="hidden shrink-0 rounded-full bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground sm:inline-flex">
                    Delivering across Kigali
                  </span>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default HeroSection;
