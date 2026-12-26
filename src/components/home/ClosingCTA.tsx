import { Link } from "react-router-dom";
import { ArrowRight, ShoppingBag } from "lucide-react";

const ClosingCTA = () => (
  <section className="container pb-12 pt-10 sm:pb-14 sm:pt-12">
    <div className="flex flex-wrap items-center justify-between gap-5 rounded-3xl border border-primary/10 bg-accent px-6 py-6 shadow-soft sm:px-8">
      <div className="flex items-center gap-4">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-soft">
          <ShoppingBag className="h-5 w-5" aria-hidden="true" />
        </span>
        <div>
          <h2 className="text-balance text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">
            Ready to shop your market?
          </h2>
          <p className="mt-1 text-pretty text-sm text-muted-foreground">
            Fresh picks, fair prices and delivery to your door across Kigali.
          </p>
        </div>
      </div>
      <Link
        to="/products"
        className="inline-flex h-12 items-center gap-2 rounded-2xl bg-primary px-6 text-sm font-bold text-primary-foreground shadow-soft transition-colors hover:bg-primary/90"
      >
        Start shopping <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Link>
    </div>
  </section>
);

export default ClosingCTA;
