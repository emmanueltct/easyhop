import { useState } from "react";
import { MapPin, ChevronDown, ChevronUp } from "lucide-react";

interface DeliveryDetailsProps {
  address?: string | null;
  description?: string | null;
  distanceKm?: number | null;
  /** When true, full details are shown by default (e.g. for drivers). */
  defaultExpanded?: boolean;
  className?: string;
}

export default function DeliveryDetails({
  address,
  description,
  distanceKm,
  defaultExpanded = false,
  className = "",
}: DeliveryDetailsProps) {
  const [expanded, setExpanded] = useState<boolean>(defaultExpanded);
  if (!address && !description) return null;

  const hasDescription = !!(description && description.trim().length > 0);

  return (
    <div className={`flex items-start gap-2 rounded-lg border bg-background p-3 ${className}`}>
      <MapPin className="h-4 w-4 text-primary mt-0.5 shrink-0" />
      <div className="flex-1 min-w-0">
        <p className="text-xs font-medium text-muted-foreground">Delivery Address</p>
        {address && <p className="text-sm text-foreground break-words">{address}</p>}
        {distanceKm != null && distanceKm > 0 && (
          <p className="text-xs text-muted-foreground">{distanceKm}km from market</p>
        )}
        {hasDescription && (
          <>
            {expanded && (
              <div className="mt-2 rounded-md bg-muted/50 p-2">
                <p className="text-xs font-medium text-muted-foreground mb-0.5">Buyer's note</p>
                <p className="text-sm text-foreground whitespace-pre-wrap break-words">{description}</p>
              </div>
            )}
            {!defaultExpanded && (
              <button
                type="button"
                onClick={() => setExpanded(v => !v)}
                className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                {expanded ? (<><ChevronUp className="h-3 w-3" /> Show less</>) : (<><ChevronDown className="h-3 w-3" /> Show more</>)}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
