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
    className="border-y border-border/70 bg-brand-surface py-12 sm:py-16"
  >
    <div className="container">
      <SectionHeading
        align="center"
        kicker="Simple and reliable"
        title="How it works"
        subtitle="From market to your doorstep in four simple steps."
        className="mb-7 sm:mb-8"
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map((step, i) => (
          <motion.div
            key={step.title}
            className="relative flex h-full flex-col rounded-[22px] border border-border/70 bg-card p-5 shadow-soft transition-all duration-300 hover:-translate-y-1 hover:border-primary/25 hover:shadow-card"
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: i * 0.08 }}
          >
            <div className="flex items-center justify-between">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent text-primary">
                <step.icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="text-xs font-extrabold tracking-[0.18em] text-muted-foreground/80">0{i + 1}</span>
            </div>
            <h3 className="mt-4 text-base font-bold tracking-tight text-foreground">{step.title}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{step.description}</p>
          </motion.div>
        ))}
      </div>
    </div>
  </section>
);

export default HowItWorks;
