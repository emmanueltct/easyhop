
import { useEffect, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { Search, Loader2, MapPin } from "lucide-react";
import {
  browserAutocomplete,
  browserPlaceDetails,
  type BrowserSuggestion,
} from "@/lib/google-maps-browser";
import type { ResolvedPlace } from "@/lib/maps";
import { toast } from "sonner";

interface Props {
  onResolved: (place: ResolvedPlace) => void;
  onSelectionInvalidated?: () => void;
  placeholder?: string;
}

export default function AddressSearch({
  onResolved,
  onSelectionInvalidated,
  placeholder,
}: Props) {
  const [q, setQ] = useState("");
  const [items, setItems] = useState<BrowserSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);

  const reqId = useRef(0);

  useEffect(() => {
    const query = q.trim();

    if (query.length < 3) {
      reqId.current += 1;
      setItems([]);
      setOpen(false);
      setLoading(false);
      return;
    }

    const id = ++reqId.current;

    const timer = window.setTimeout(async () => {
      setLoading(true);

      try {
        const results = await browserAutocomplete(query);

        // Ignore outdated search responses.
        if (id !== reqId.current) return;

        setItems(results);
        setOpen(true);
      } catch (error) {
        if (id !== reqId.current) return;

        setItems([]);
        setOpen(false);

        console.error("Geoapify address autocomplete failed:", error);

        toast.error(
          error instanceof Error
            ? error.message
            : "Address search failed. Please try again.",
        );
      } finally {
        if (id === reqId.current) {
          setLoading(false);
        }
      }
    }, 300);

    return () => {
      window.clearTimeout(timer);
    };
  }, [q]);

  const pick = async (suggestion: BrowserSuggestion) => {
    // Invalidate pending autocomplete requests.
    reqId.current += 1;

    setOpen(false);
    setQ(suggestion.text);
    setItems([]);
    setLoading(true);

    try {
      const place = await browserPlaceDetails(suggestion.prediction);

      if (
        !Number.isFinite(place.lat) ||
        !Number.isFinite(place.lng)
      ) {
        throw new Error("The selected address has invalid coordinates.");
      }

      onResolved(place);
    } catch (error) {
      console.error("Geoapify place selection failed:", error);

      toast.error(
        error instanceof Error
          ? error.message
          : "Could not find that address. Please try another search.",
      );

      onSelectionInvalidated?.();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative w-full">
      <Search
        aria-hidden="true"
        className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground"
      />

      <Input
        value={q}
        onChange={(event) => {
          setQ(event.target.value);
          setItems([]);
          setOpen(false);
          onSelectionInvalidated?.();
        }}
        onFocus={() => {
          if (items.length > 0) setOpen(true);
        }}
        onBlur={() => {
          window.setTimeout(() => setOpen(false), 150);
        }}
        placeholder={
          placeholder || "Search your delivery address or landmark"
        }
        className="w-full pl-9 pr-9"
        aria-label="Search delivery address or landmark"
        aria-autocomplete="list"
        aria-expanded={open && items.length > 0}
        autoComplete="off"
        required
      />

      {loading && (
        <Loader2
          aria-label="Searching addresses"
          className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-muted-foreground"
        />
      )}

      {open && items.length > 0 && (
        <ul
          role="listbox"
          aria-label="Address suggestions"
          className="absolute z-50 mt-1 max-h-60 w-full overflow-y-auto rounded-lg border bg-popover shadow-lg"
        >
          {items.map((suggestion) => (
            <li key={suggestion.placeId} role="option" aria-selected={false}>
              <button
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => void pick(suggestion)}
                className="flex w-full items-start gap-2 px-3 py-2.5 text-left text-sm text-popover-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <span className="min-w-0 break-words">
                  {suggestion.text}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

