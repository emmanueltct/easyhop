import { Leaf } from "lucide-react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";

interface BrandLogoProps {
  variant?: "default" | "light";
  className?: string;
  to?: string;
}

const BrandLogo = ({ variant = "default", className, to = "/" }: BrandLogoProps) => (
  <Link to={to} aria-label="E-SOKO home" className={cn("inline-flex shrink-0 items-center gap-2.5", className)}>
    <span
      className={cn(
        "flex h-10 w-10 items-center justify-center rounded-2xl shadow-soft",
        variant === "light" ? "bg-primary-foreground text-primary" : "bg-primary text-primary-foreground",
      )}
    >
      <Leaf className="h-5 w-5" aria-hidden="true" />
    </span>
    <span className="flex flex-col leading-none">
      <span
        className={cn(
          "text-xl font-extrabold tracking-[-0.02em]",
          variant === "light" ? "text-primary-foreground" : "text-foreground",
        )}
      >
        E-SOKO
      </span>
      <span
        className={cn(
          "mt-1 text-[9px] font-bold uppercase tracking-[0.22em]",
          variant === "light" ? "text-primary-foreground/70" : "text-primary/70",
        )}
      >
        Fresh market
      </span>
    </span>
  </Link>
);

export default BrandLogo;
