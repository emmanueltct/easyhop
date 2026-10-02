import { useEffect, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { Search, Loader2, MapPin } from "lucide-react";
import { mapsAutocomplete, mapsPlaceDetails, type ResolvedPlace } from "@/lib/maps";
import { toast } from "sonner";

interface Props {
  onResolved: (place: ResolvedPlace) => void;
  placeholder?: string;
}

/** Google Maps address / landmark search with an app-owned suggestion list. */
export default function AddressSearch({ onResolved, placeholder }: Props) {
  const [q, setQ] = useState("");
  const [items, setItems] = useState<{ placeId: string; text: string }[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const token = useRef<string>(crypto.randomUUID());
  const reqId = useRef(0);

  useEffect(() => {
    if (q.trim().length < 3) { setItems([]); return; }
    const id = ++reqId.current;
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const r = await mapsAutocomplete(q.trim(), token.current);
        if (id === reqId.current) { setItems(r.suggestions); setOpen(true); }
      } catch { if (id === reqId.current) setItems([]); }
      finally { if (id === reqId.current) setLoading(false); }
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const pick = async (placeId: string, text: string) => {
    setOpen(false); setQ(text); setLoading(true);
    try {
      const p = await mapsPlaceDetails(placeId, token.current);
      if (p?.lat == null) throw new Error("Location not found");
      onResolved(p);
    } catch (e: any) {
      toast.error(e.message || "Could not find that place. Try another search.");
    } finally {
      setLoading(false);
      token.current = crypto.randomUUID();
    }
  };

  return (
    <div className="relative">
      <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
      <Input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onFocus={() => items.length && setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder={placeholder || "Search address or landmark on Google Maps"}
        className="pl-9 pr-9"
        aria-label="Search address on Google Maps"
      />
      {loading && <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-muted-foreground" />}
      {open && items.length > 0 && (
        <ul className="absolute z-50 mt-1 w-full rounded-lg border bg-popover shadow-lg max-h-60 overflow-auto">
          {items.map((s) => (
            <li key={s.placeId}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(s.placeId, s.text)}
                className="flex w-full items-start gap-2 px-3 py-2.5 text-left text-sm text-popover-foreground hover:bg-muted"
              >
                <MapPin className="h-4 w-4 mt-0.5 shrink-0 text-primary" />
                <span>{s.text}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
