import { supabase } from "@/integrations/supabase/client";
import { FunctionsHttpError } from "@supabase/supabase-js";

export type AddressParts = { district: string; sector: string; cell: string; village: string; street: string };
export type ResolvedPlace = { lat: number; lng: number; formatted_address: string; name?: string; parts: AddressParts };
export type RouteQuote = { quote_id: string; distance_km: number; duration_minutes: number | null };

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke("maps", { body });
  if (error) {
    let msg = error.message;
    if (error instanceof FunctionsHttpError) {
      try { msg = (await error.context.json())?.error || msg; } catch { /* ignore */ }
    }
    throw new Error(msg);
  }
  if (data?.error) throw new Error(data.error);
  return data as T;
}

export const mapsAutocomplete = (input: string, sessionToken: string) =>
  call<{ suggestions: { placeId: string; text: string }[] }>({ action: "autocomplete", input, sessionToken });
export const mapsPlaceDetails = (placeId: string, sessionToken?: string) =>
  call<ResolvedPlace>({ action: "details", placeId, sessionToken });
export const mapsReverse = (lat: number, lng: number) =>
  call<ResolvedPlace & { found: boolean }>({ action: "reverse", lat, lng });
export const mapsGeocode = (address: string) =>
  call<ResolvedPlace & { found: boolean }>({ action: "geocode", address });
export const mapsRoute = (market_id: string, dest_lat: number, dest_lng: number) =>
  call<RouteQuote>({ action: "route", market_id, dest_lat, dest_lng });

export const googleMapsLink = (lat?: number | null, lng?: number | null) =>
  lat != null && lng != null ? `https://www.google.com/maps/search/?api=1&query=${lat},${lng}` : null;
