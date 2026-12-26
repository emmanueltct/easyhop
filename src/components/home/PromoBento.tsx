import { Link } from "react-router-dom";
import { ArrowRight, Bike, Sparkles } from "lucide-react";
import promoProduce from "@/assets/promo-produce.jpg";

const deliverySteps = [
  "Order from your favourite local market",
  "We buy, check and pack it fresh",
  "Your rider brings it to your door",
];

const PromoBento = () => (
  <section className="container py-10 sm:py-14">
    <div className="grid gap-5 lg:grid-cols-[1.65fr_1fr]">
      <div className="relative flex min-h-[280px] items-center overflow-hidden rounded-[28px] bg-brand-ink shadow-card sm:min-h-[300px]">
        <img
          src={promoProduce}
          alt="Fresh seasonal produce"
          loading="lazy"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div
          className="absolute inset-0 bg-gradient-to-r from-primary via-primary/80 to-primary/10"
          aria-hidden="true"
        />
        <div className="relative z-10 max-w-lg p-6 text-primary-foreground sm:p-10">
          <span className="inline-flex items-center gap-2 rounded-full border border-primary-foreground/20 bg-primary-foreground/15 px-3 py-1.5 text-[10.5px] font-bold uppercase tracking-[0.14em]">
            <Sparkles className="h-3.5 w-3.5 text-secondary" aria-hidden="true" /> Seasonal picks
          </span>
          <h2 className="mt-4 text-balance text-2xl font-extrabold leading-[1.08] tracking-tight sm:text-[2rem]">
            Fresh from the market, daily.
          </h2>
          <p className="mt-3 max-w-sm text-pretty text-sm leading-relaxed text-primary-foreground/80">
            Hand-picked each morning from local markets — packed with care and delivered the same day.
          </p>
          <Link
            to="/products"
            className="mt-6 inline-flex h-11 items-center gap-2 rounded-2xl bg-background px-5 text-sm font-bold text-primary transition-colors hover:bg-brand-citrus hover:text-brand-ink"
          >
            Shop seasonal picks <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>

      <aside className="flex flex-col rounded-[28px] border border-border/70 bg-card p-6 shadow-soft sm:p-7">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-citrus/20 text-primary">
          <Bike className="h-5 w-5" aria-hidden="true" />
        </span>
        <h2 className="mt-4 text-balance text-xl font-extrabold tracking-tight text-foreground sm:text-[1.35rem]">
          Delivery, simplified.
        </h2>
        <p className="mt-2 text-pretty text-sm leading-relaxed text-muted-foreground">
          Tell us where you are, choose how your order travels and follow it all the way to your door.
        </p>
        <ol className="mt-5 flex flex-col gap-2.5">
          {deliverySteps.map((step, index) => (
            <li key={step} className="flex items-start gap-2.5 text-sm font-medium text-foreground/90">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent text-[10.5px] font-extrabold text-primary">
                {index + 1}
              </span>
              {step}
            </li>
          ))}
        </ol>
        <a
          href="#how"
          className="mt-auto inline-flex items-center gap-1.5 pt-5 text-sm font-bold text-primary transition-colors hover:text-primary/80"
        >
          See how it works <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </a>
      </aside>
    </div>
  </section>
);

export default PromoBento;
