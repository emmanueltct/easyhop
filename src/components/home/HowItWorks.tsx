import { motion } from "framer-motion";
import { Home, MapPin, ShoppingBag, Truck } from "lucide-react";
import SectionHeading from "@/components/shared/SectionHeading";

const steps = [
  { icon: MapPin, title: "Choose a market", description: "Browse vendors and products from local markets near you." },
  { icon: ShoppingBag, title: "Add to cart", description: "Pick fresh products at clear prices with the size you need." },
  { icon: Truck, title: "We deliver", description: "Our agents buy and pack while a local rider brings it over." },
  { icon: Home, title: "Enjoy fresh", description: "Receive fresh produce at your door and track every step." },
];

const HowItWorks = () => (
  <section
    id="how"
    className="border-y border-border/70 bg-brand-surface py-6 sm:py-16"
  >
    <div className="container">
      {/* Mobile heading */}
      <div className="mb-4 sm:hidden">
        <p className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-primary">
          <span className="h-1.5 w-1.5 rounded-full bg-secondary" aria-hidden="true" />
          Simple &amp; reliable
        </p>
        <div className="mt-1 flex items-end justify-between gap-3">
          <h2 className="text-[21px] font-extrabold tracking-tight text-foreground">How it works</h2>
          <span className="pb-0.5 text-[11px] font-medium text-muted-foreground">4 quick steps</span>
        </div>
      </div>

      <SectionHeading
        align="center"
        kicker="Simple and reliable"
        title="How it works"
        subtitle="From market to your doorstep in four simple steps."
        className="mb-7 hidden sm:flex sm:mb-8"
      />

      <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
        {steps.map((step, i) => (
          <motion.div
            key={step.title}
            className="relative flex h-full flex-col rounded-[18px] border border-border/70 bg-card p-3.5 shadow-soft transition-all duration-300 hover:-translate-y-1 hover:border-primary/25 hover:shadow-card sm:rounded-[22px] sm:p-5"
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: i * 0.08 }}
          >
            <div className="flex items-center justify-between">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-primary sm:h-12 sm:w-12 sm:rounded-2xl">
                <step.icon className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
              </span>
              <span className="rounded-full bg-muted px-2 py-0.5 text-[9.5px] font-extrabold tracking-[0.12em] text-muted-foreground sm:bg-transparent sm:p-0 sm:text-xs sm:tracking-[0.18em] sm:text-muted-foreground/80">
                0{i + 1}
              </span>
            </div>
            <h3 className="mt-2.5 text-[13px] font-bold leading-tight tracking-tight text-foreground sm:mt-4 sm:text-base">
              {step.title}
            </h3>
            <p className="mt-1 text-[11px] leading-snug text-muted-foreground sm:mt-1.5 sm:text-sm sm:leading-relaxed">
              {step.description}
            </p>
          </motion.div>
        ))}
      </div>
    </div>
  </section>
);

export default HowItWorks;
