import { BadgeCheck, Bike, ShieldCheck, Sprout } from "lucide-react";
import type { LucideIcon } from "lucide-react";

interface TrustItem {
  icon: LucideIcon;
  title: string;
  description: string;
}

const trustItems: TrustItem[] = [
  { icon: Sprout, title: "Local and fresh", description: "Bought from vendors each morning" },
  { icon: BadgeCheck, title: "Fair prices", description: "Clear per-unit pricing, no surprises" },
  { icon: Bike, title: "Fast delivery", description: "Bike couriers across Kigali" },
  { icon: ShieldCheck, title: "Secure payments", description: "Mobile Money with buyer protection" },
];

const TrustStrip = () => (
  <section className="container pt-6">
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:gap-4">
      {trustItems.map((item) => (
        <div
          key={item.title}
          className="flex items-center gap-3.5 rounded-2xl border border-border/70 bg-card px-4 py-3.5 shadow-soft"
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-accent text-primary">
            <item.icon className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-[13.5px] font-bold leading-tight text-foreground">{item.title}</p>
            <p className="mt-0.5 text-xs leading-snug text-muted-foreground">{item.description}</p>
          </div>
        </div>
      ))}
    </div>
  </section>
);

export default TrustStrip;
