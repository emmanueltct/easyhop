import { motion } from "framer-motion";
import { MapPin, ShoppingCart, Truck, CheckCircle } from "lucide-react";

const steps = [
  { icon: MapPin, title: "Choose a Market", description: "Select from local markets near you" },
  { icon: ShoppingCart, title: "Add to Cart", description: "Pick fresh products at the best prices" },
  { icon: Truck, title: "We Deliver", description: "Our agents buy and drivers deliver" },
  { icon: CheckCircle, title: "Enjoy!", description: "Receive fresh produce at your door" },
];

const HowItWorks = () => (
  <section className="container py-16">
    <motion.div
      className="text-center"
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
    >
      <h2 className="text-2xl font-bold text-foreground md:text-3xl">How It Works</h2>
      <p className="mt-2 text-muted-foreground">From market to your doorstep in 4 simple steps</p>
    </motion.div>

    <div className="mt-12 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
      {steps.map((step, i) => (
        <motion.div
          key={i}
          className="relative text-center"
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ delay: i * 0.15 }}
        >
          {i < steps.length - 1 && (
            <div className="absolute right-0 top-8 hidden h-0.5 w-full translate-x-1/2 bg-border lg:block" />
          )}
          <div className="relative mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl gradient-hero text-primary-foreground">
            <step.icon className="h-7 w-7" />
            <span className="absolute -right-1 -top-1 flex h-6 w-6 items-center justify-center rounded-full bg-accent text-xs font-bold text-accent-foreground">
              {i + 1}
            </span>
          </div>
          <h3 className="font-bold text-foreground">{step.title}</h3>
          <p className="mt-1 text-sm text-muted-foreground">{step.description}</p>
        </motion.div>
      ))}
    </div>
  </section>
);

export default HowItWorks;
