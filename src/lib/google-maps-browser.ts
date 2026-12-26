
import type { ResolvedPlace } from "@/lib/maps";

const GEOAPIFY_URL = "https://api.geoapify.com/v1/geocode";

function getApiKey() {
  const key = import.meta.env.VITE_GEOAPIFY_API_KEY;

  if (!key) {
    throw new Error("Geoapify API key is missing from .env");
  }

  return key;
}

type GeoapifyResult = {
  place_id?: string;
  name?: string;
  formatted?: string;
  lat: number;
  lon: number;
  country_code?: string;
  district?: string;
  county?: string;
  state?: string;
  city?: string;
  city_district?: string;
  suburb?: string;
  quarter?: string;
  neighbourhood?: string;
  village?: string;
  hamlet?: string;
  street?: string;
  housenumber?: string;
  [key: string]: unknown;
};

export type BrowserSuggestion = {
  placeId: string;
  text: string;
  prediction: GeoapifyResult;
};

export async function browserAutocomplete(
  input: string,
): Promise<BrowserSuggestion[]> {
  const params = new URLSearchParams({
    text: input,
    filter: "countrycode:rw",
    bias: "proximity:30.0619,-1.9441",
    limit: "6",
    format: "json",
    apiKey: getApiKey(),
  });

  const response = await fetch(
    `${GEOAPIFY_URL}/autocomplete?${params.toString()}`,
  );

  if (!response.ok) {
    throw new Error(
      `Address search failed (${response.status}). Check your Geoapify key and quota.`,
    );
  }

  const data = await response.json();
  const results: GeoapifyResult[] = data.results || [];

  return results.map((result) => ({
    placeId:
      result.place_id ||
      `${result.lat},${result.lon}`,
    text:
      result.formatted ||
      result.name ||
      `${result.lat}, ${result.lon}`,
    prediction: result,
  }));
}

export async function browserPlaceDetails(
  result: GeoapifyResult,
): Promise<ResolvedPlace> {
  if (
    typeof result.lat !== "number" ||
    typeof result.lon !== "number"
  ) {
    throw new Error("The selected address has no valid coordinates.");
  }

  const street = [
    result.housenumber,
    result.street,
  ].filter(Boolean).join(" ");

  return {
    lat: result.lat,
    lng: result.lon,
    formatted_address: result.formatted || "",
    name: result.name || "",
    parts: {
      district: result.district || result.county || result.state || "",
      sector: result.city_district || result.suburb || result.city || "",
      cell: result.quarter || result.neighbourhood || "",
      village: result.village || result.hamlet || "",
      street: street || result.name || "",
    },
  };
}
