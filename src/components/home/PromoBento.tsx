import { Link } from "react-router-dom";
import { ArrowRight, Bike, Sparkles } from "lucide-react";
import promoProduce from "@/assets/promo-produce.jpg";

const deliverySteps = [
  "Order from your favourite local market",
  "We buy, check and pack it fresh",
  "Your rider brings it to your door",
];

const PromoBento = () => (
  <section className="container py-6 sm:py-14">
    <div className="grid gap-4 sm:gap-5 lg:grid-cols-[1.65fr_1fr]">
      <div className="relative flex min-h-[212px] items-center overflow-hidden rounded-[24px] bg-brand-ink shadow-card sm:min-h-[300px] sm:rounded-[28px]">
        <img
          src={promoProduce}
          alt="Fresh seasonal produce"
          loading="lazy"
          className="absolute inset-0 h-full w-full object-cover object-right"
        />
        <div
          className="absolute inset-0 bg-gradient-to-r from-primary via-primary/85 to-primary/10"
          aria-hidden="true"
        />
        <div className="relative z-10 max-w-[300px] p-5 text-primary-foreground sm:max-w-lg sm:p-10">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-primary-foreground/20 bg-primary-foreground/15 px-2.5 py-1 text-[9.5px] font-bold uppercase tracking-[0.14em] sm:gap-2 sm:px-3 sm:py-1.5 sm:text-[10.5px]">
            <Sparkles className="h-3 w-3 text-secondary sm:h-3.5 sm:w-3.5" aria-hidden="true" /> Seasonal picks
          </span>
          <h2 className="mt-3 text-balance text-[22px] font-extrabold leading-[1.1] tracking-tight sm:mt-4 sm:text-[2rem] sm:leading-[1.08]">
            Fresh from the market, daily.
          </h2>
          <p className="mt-2 max-w-[260px] text-pretty text-[12.5px] leading-relaxed text-primary-foreground/80 sm:mt-3 sm:max-w-sm sm:text-sm">
            Hand-picked each morning from local markets — packed with care and delivered the same day.
          </p>
          <Link
            to="/products"
            className="mt-4 inline-flex h-10 items-center gap-2 rounded-full bg-background px-4 text-[13px] font-bold text-primary shadow-soft transition-colors hover:bg-brand-citrus hover:text-brand-ink sm:mt-6 sm:h-11 sm:rounded-2xl sm:px-5 sm:text-sm"
          >
            Shop seasonal picks <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>

      <aside className="flex flex-col rounded-[24px] border border-border/70 bg-card p-4 shadow-soft sm:rounded-[28px] sm:p-7">
        <div className="flex items-center gap-3 sm:block">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-citrus/20 text-primary sm:h-12 sm:w-12 sm:rounded-2xl">
            <Bike className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
          </span>
          <h2 className="text-balance text-[17px] font-extrabold tracking-tight text-foreground sm:mt-4 sm:text-[1.35rem]">
            Delivery, simplified.
          </h2>
        </div>
        <p className="mt-2 text-pretty text-[12.5px] leading-relaxed text-muted-foreground sm:mt-2 sm:text-sm">
          Tell us where you are, choose how your order travels and follow it all the way to your door.
        </p>
        <ol className="mt-3.5 flex flex-col gap-2 sm:mt-5 sm:gap-2.5">
          {deliverySteps.map((step, index) => (
            <li key={step} className="flex items-start gap-2 text-[12.5px] font-medium text-foreground/90 sm:gap-2.5 sm:text-sm">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent text-[10px] font-extrabold text-primary sm:mt-0 sm:text-[10.5px]">
                {index + 1}
              </span>
              {step}
            </li>
          ))}
        </ol>
        <a
          href="#how"
          className="mt-auto inline-flex items-center gap-1.5 pt-4 text-[12.5px] font-bold text-primary transition-colors hover:text-primary/80 sm:pt-5 sm:text-sm"
        >
          See how it works <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
        </a>
      </aside>
    </div>
  </section>
);

export default PromoBento;
