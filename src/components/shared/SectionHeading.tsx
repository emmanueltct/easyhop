import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";

interface SectionHeadingProps {
  kicker?: string;
  title: string;
  subtitle?: string;
  actionLabel?: string;
  actionTo?: string;
  actionClassName?: string;
  align?: "left" | "center";
  className?: string;
}

const SectionHeading = ({
  kicker,
  title,
  subtitle,
  actionLabel,
  actionTo,
  actionClassName,
  align = "left",
  className,
}: SectionHeadingProps) => (
  <div
    className={cn(
      "mb-6 flex flex-wrap items-end justify-between gap-4 sm:mb-8",
      align === "center" && "flex-col items-center text-center",
      className,
    )}
  >
    <div className={cn("max-w-2xl", align === "center" && "mx-auto")}>
      {kicker && (
        <p className="mb-2 inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-primary">
          <span className="h-1.5 w-1.5 rounded-full bg-secondary" aria-hidden="true" />
          {kicker}
        </p>
      )}
      <h2 className="text-balance text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
        {title}
      </h2>
      {subtitle && (
        <p className="mt-1.5 max-w-xl text-pretty text-sm text-muted-foreground sm:text-[15px]">
          {subtitle}
        </p>
      )}
    </div>
    {actionLabel && actionTo && (
      <Link
        to={actionTo}
        className={cn(
          "group inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border bg-card px-4 py-2 text-sm font-semibold text-primary shadow-soft transition-all duration-200 hover:border-primary hover:bg-primary hover:text-primary-foreground",
          actionClassName,
        )}
      >
        {actionLabel}
        <ArrowRight
          className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5"
          aria-hidden="true"
        />
      </Link>
    )}
  </div>
);

export default SectionHeading;
