import { BadgeCheck, Bike, ShieldCheck, Sprout } from "lucide-react";
import type { LucideIcon } from "lucide-react";

interface TrustItem {
  icon: LucideIcon;
  title: string;
  description: string;
}

const trustItems: TrustItem[] = [
  { icon: Sprout, title: "Local and fresh", description: "Bought each morning" },
  { icon: BadgeCheck, title: "Fair prices", description: "Clear per-unit pricing" },
  { icon: Bike, title: "Fast delivery", description: "Bike couriers in Kigali" },
  { icon: ShieldCheck, title: "Secure payments", description: "Protected Mobile Money" },
];

const TrustStrip = () => (
  <section className="container pt-4 sm:pt-6 lg:hidden">
    <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4 lg:gap-4">
      {trustItems.map((item) => (
        <div
          key={item.title}
          className="flex items-center gap-2.5 rounded-2xl border border-border/70 bg-card px-3 py-2.5 shadow-soft sm:gap-3.5 sm:px-4 sm:py-3.5"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent text-primary sm:h-11 sm:w-11 sm:rounded-2xl">
            <item.icon className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-bold leading-tight text-foreground sm:text-[13.5px]">{item.title}</p>
            <p className="mt-0.5 line-clamp-2 text-[10px] leading-snug text-muted-foreground sm:text-xs">
              {item.description}
            </p>
          </div>
        </div>
      ))}
    </div>
  </section>
);

export default TrustStrip;
