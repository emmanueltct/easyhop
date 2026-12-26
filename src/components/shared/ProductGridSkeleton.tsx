import { cn } from "@/lib/utils";

interface ProductGridSkeletonProps {
  count?: number;
  className?: string;
}

const ProductGridSkeleton = ({ count = 10, className }: ProductGridSkeletonProps) => (
  <div
    className={cn(
      "grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 xl:grid-cols-5",
      className,
    )}
    aria-hidden="true"
  >
    {Array.from({ length: count }).map((_, index) => (
      <div
        key={index}
        className="overflow-hidden rounded-2xl border border-border/70 bg-card shadow-soft"
      >
        <div className="aspect-[4/3] animate-pulse bg-muted" />
        <div className="space-y-2.5 p-3.5">
          <div className="h-2.5 w-16 animate-pulse rounded-full bg-muted" />
          <div className="h-4 w-4/5 animate-pulse rounded-full bg-muted" />
          <div className="h-4 w-1/2 animate-pulse rounded-full bg-muted" />
          <div className="mt-3 flex items-center justify-between gap-2">
            <div className="h-5 w-20 animate-pulse rounded-full bg-muted" />
            <div className="h-9 w-9 animate-pulse rounded-xl bg-muted" />
          </div>
        </div>
      </div>
    ))}
  </div>
);

export default ProductGridSkeleton;
