import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface PageIntroProps {
  eyebrow?: string;
  title: string;
  description?: string;
  icon?: LucideIcon;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
}

const PageIntro = ({
  eyebrow,
  title,
  description,
  icon: Icon,
  actions,
  children,
  className,
}: PageIntroProps) => (
  <section
    className={cn(
      "relative overflow-hidden rounded-3xl border border-border/70 bg-gradient-to-br from-accent via-card to-card px-5 py-6 shadow-soft sm:px-8 sm:py-8",
      className,
    )}
  >
    <div className="relative flex flex-wrap items-center justify-between gap-5">
      <div className="flex min-w-0 items-start gap-4">
        {Icon && (
          <span className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-soft sm:flex">
            <Icon className="h-6 w-6" aria-hidden="true" />
          </span>
        )}
        <div className="min-w-0">
          {eyebrow && (
            <p className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-primary">
              {eyebrow}
            </p>
          )}
          <h1 className="text-balance text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            {title}
          </h1>
          {description && (
            <p className="mt-1.5 max-w-2xl text-pretty text-sm text-muted-foreground sm:text-[15px]">
              {description}
            </p>
          )}
        </div>
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
    {children && <div className="relative mt-6">{children}</div>}
  </section>
);

export default PageIntro;
