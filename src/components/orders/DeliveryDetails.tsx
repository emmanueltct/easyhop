import { useState } from "react";
import { MapPin, ChevronDown, ChevronUp, Navigation, Clock } from "lucide-react";

interface DeliveryDetailsProps {
  address?: string | null;
  description?: string | null;
  distanceKm?: number | null;
  /** Full order row — used for saved coordinates, Google Maps link and fee snapshot. */
  order?: any;
  /** When true, full details are shown by default (e.g. for drivers). */
  defaultExpanded?: boolean;
  className?: string;
}

const SOURCE_LABEL: Record<string, string> = {
  gps: "Shared GPS location",
  google_search: "Google Maps search",
  saved_address: "Saved address",
  manual_geocoded: "Typed address (located on map)",
  manual: "Typed address",
};

export default function DeliveryDetails({
  address, description, distanceKm, order, defaultExpanded = false, className = "",
}: DeliveryDetailsProps) {
  const [expanded, setExpanded] = useState<boolean>(defaultExpanded);
  const lat = order?.delivery_lat;
  const lng = order?.delivery_lng;
  const mapsUrl: string | null = order?.google_maps_location_url
    || (lat != null && lng != null && Number(lat) !== 0 ? `https://www.google.com/maps/search/?api=1&query=${lat},${lng}` : null);
  if (!address && !description && !mapsUrl) return null;

  const desc = (description || "").trim();
  const lines = desc.split("\n").map(s => s.trim()).filter(Boolean);
  let label: string | null = order?.address_label || null;
  let restDescription = desc;
  if (lines.length > 0 && lines[0].startsWith("📍 ")) {
    label = label || lines[0].replace(/^📍\s*/, "");
    restDescription = lines.slice(1).join("\n");
  }
  const hasDescription = restDescription.length > 0;
  const structured = order && [order.street_address, order.village, order.cell, order.sector, order.district].filter(Boolean).join(", ");
  const minutes = order?.estimated_delivery_minutes;

  return (
    <div className={`flex items-start gap-2 rounded-lg border bg-background p-3 ${className}`}>
      <MapPin className="h-4 w-4 text-primary mt-0.5 shrink-0" />
      <div className="flex-1 min-w-0 space-y-1">
        <div className="flex items-center gap-2 flex-wrap">
          <p className="text-xs font-medium text-muted-foreground">Delivery Address</p>
          {label && (
            <span className="inline-flex items-center rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">{label}</span>
          )}
        </div>
        {address && <p className="text-sm text-foreground break-words">{address}</p>}
        {order?.formatted_address && order.formatted_address !== address && (
          <p className="text-xs text-muted-foreground break-words">Delivery location: {order.formatted_address}</p>
        )}
        {structured && !address?.includes(structured) && <p className="text-xs text-muted-foreground">{structured}</p>}
        {(distanceKm != null && distanceKm > 0) && (
          <p className="text-xs text-muted-foreground flex items-center gap-1">
            {distanceKm} km driving from market
            {minutes ? <><Clock className="h-3 w-3 ml-1" /> ~{minutes} min</> : null}
          </p>
        )}
        {order?.location_source && (
          <p className="text-[11px] text-muted-foreground">Location method: {SOURCE_LABEL[order.location_source] || "Location selected on map"}</p>
        )}
        {mapsUrl && (
          <a
            href={mapsUrl}
            target="_blank"
            rel="noreferrer"
            className="mt-1 inline-flex min-h-10 items-center gap-1.5 rounded-md bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90"
          >
            <Navigation className="h-3.5 w-3.5" /> Open in Google Maps
          </a>
        )}
        {hasDescription && (
          <>
            {expanded && (
              <div className="mt-2 rounded-md bg-muted/50 p-2">
                <p className="text-xs font-medium text-muted-foreground mb-0.5">Buyer's note</p>
                <p className="text-sm text-foreground whitespace-pre-wrap break-words">{restDescription}</p>
              </div>
            )}
            {!defaultExpanded && (
              <button type="button" onClick={() => setExpanded(v => !v)} className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
                {expanded ? (<><ChevronUp className="h-3 w-3" /> Show less</>) : (<><ChevronDown className="h-3 w-3" /> Show more</>)}
              </button>
            )}
          </>
        )}
        {order && (Number(order.packing_fee) > 0 || (order.extra_fees?.length ?? 0) > 0) && (
          <div className="mt-2 rounded-md border p-2 text-xs space-y-0.5">
            {order.subtotal != null && <div className="flex justify-between"><span className="text-muted-foreground">Subtotal</span><span>{Number(order.subtotal).toLocaleString()} RWF</span></div>}
            <div className="flex justify-between"><span className="text-muted-foreground">Delivery fee</span><span>{Number(order.transport_fee || 0).toLocaleString()} RWF</span></div>
            {(order.extra_fees || []).map((f: any) => (
              <div key={f.code} className="flex justify-between"><span className="text-muted-foreground">{f.name}</span><span>{Number(f.amount).toLocaleString()} RWF</span></div>
            ))}
            <div className="flex justify-between font-semibold border-t pt-0.5"><span>Total</span><span>{Number(order.total || 0).toLocaleString()} RWF</span></div>
          </div>
        )}
      </div>
    </div>
  );
}
