import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}

const EmptyState = ({ icon: Icon, title, description, action, className }: EmptyStateProps) => (
  <div
    className={cn(
      "flex flex-col items-center justify-center rounded-3xl border border-dashed border-border bg-card/60 px-6 py-14 text-center sm:py-16",
      className,
    )}
  >
    <span className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-accent text-primary">
      <Icon className="h-7 w-7" aria-hidden="true" />
    </span>
    <h2 className="text-balance text-lg font-bold text-foreground sm:text-xl">{title}</h2>
    {description && (
      <p className="mt-1.5 max-w-md text-pretty text-sm text-muted-foreground">{description}</p>
    )}
    {action && <div className="mt-5">{action}</div>}
  </div>
);

export default EmptyState;
