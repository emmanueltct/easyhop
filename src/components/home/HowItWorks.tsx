import { motion } from "framer-motion";
import { MapPin, ShoppingCart, Truck, CheckCircle } from "lucide-react";
import SectionHeading from "@/components/shared/SectionHeading";

const steps = [
  { icon: MapPin, title: "Choose a Market", description: "Select from local markets near you" },
  { icon: ShoppingCart, title: "Add to Cart", description: "Pick fresh products at the best prices" },
  { icon: Truck, title: "We Deliver", description: "Our agents buy and drivers deliver" },
  { icon: CheckCircle, title: "Enjoy!", description: "Receive fresh produce at your door" },
];

const HowItWorks = () => (
  <section className="container py-12 sm:py-16">
    <SectionHeading
      align="center"
      kicker="Simple and reliable"
      title="How it works"
      subtitle="From market to your doorstep in 4 simple steps"
    />

    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {steps.map((step, i) => (
        <motion.div
          key={i}
          className="relative flex h-full flex-col rounded-2xl border border-border/70 bg-card p-5 shadow-soft transition-all duration-300 hover:-translate-y-1 hover:border-primary/25 hover:shadow-card"
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ delay: i * 0.08 }}
        >
          <div className="flex items-center justify-between">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent text-primary">
              <step.icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="text-xs font-bold tracking-[0.18em] text-muted-foreground">0{i + 1}</span>
          </div>
          <h3 className="mt-4 text-base font-bold text-foreground">{step.title}</h3>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{step.description}</p>
        </motion.div>
      ))}
    </div>
  </section>
);

export default HowItWorks;
