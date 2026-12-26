import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";

interface BrandLogoProps {
  variant?: "default" | "light";
  className?: string;
  to?: string;
}

const BrandLogo = ({ variant = "default", className, to = "/" }: BrandLogoProps) => (
  <Link
    to={to}
    aria-label="SokoFresh — Fresher, cheaper, closer to you"
    className={cn("inline-flex shrink-0 items-center", className)}
  >
    <img
      src="/sokofresh-logo.png"
      alt="SokoFresh — Fresher, cheaper, closer to you"
      width={1000}
      height={274}
      className={cn(
        "w-auto object-contain",
        variant === "light"
          ? "h-12 rounded-2xl bg-primary-foreground px-3 py-1.5 shadow-soft sm:h-14 sm:px-4 sm:py-2"
          : "h-10 mix-blend-multiply sm:h-11",
      )}
    />
  </Link>
);

export default BrandLogo;
