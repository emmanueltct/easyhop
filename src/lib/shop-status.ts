import { supabase } from "@/integrations/supabase/client";

export interface ShopSettings {
  is_open_24h: boolean;
  opening_time: string; // "HH:MM:SS"
  closing_time: string;
  closed_message: string;
  emergency_closed: boolean;
  emergency_message: string;
  delivery_time_message: string;
}

export interface ShopStatus {
  open: boolean;
  reason: "open_24h" | "within_hours" | "outside_hours" | "emergency";
  message: string;
  settings: ShopSettings | null;
}

const DEFAULT_SETTINGS: ShopSettings = {
  is_open_24h: false,
  opening_time: "08:00:00",
  closing_time: "20:00:00",
  closed_message: "We are currently closed. Please come back during our working hours.",
  emergency_closed: false,
  emergency_message: "The shop is temporarily closed. We'll be back soon.",
  delivery_time_message: "Your order will be delivered within 1-3 hours.",
};

const parseTime = (t: string): number => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + (m || 0);
};

export const computeShopStatus = (s: ShopSettings | null): ShopStatus => {
  const settings = s || DEFAULT_SETTINGS;
  if (settings.emergency_closed) {
    return { open: false, reason: "emergency", message: settings.emergency_message, settings };
  }
  if (settings.is_open_24h) {
    return { open: true, reason: "open_24h", message: "Open 24/7", settings };
  }
  const now = new Date();
  const cur = now.getHours() * 60 + now.getMinutes();
  const open = parseTime(settings.opening_time);
  const close = parseTime(settings.closing_time);
  const isOpen = open <= close ? cur >= open && cur < close : cur >= open || cur < close;
  return {
    open: isOpen,
    reason: isOpen ? "within_hours" : "outside_hours",
    message: isOpen
      ? `Open today ${settings.opening_time.slice(0, 5)} – ${settings.closing_time.slice(0, 5)}`
      : settings.closed_message,
    settings,
  };
};

let cached: { at: number; data: ShopSettings | null } | null = null;
const CACHE_MS = 30_000;

export const fetchShopSettings = async (force = false): Promise<ShopSettings | null> => {
  if (!force && cached && Date.now() - cached.at < CACHE_MS) return cached.data;
  const { data } = await supabase.from("shop_settings" as any).select("*").eq("id", 1).maybeSingle();
  cached = { at: Date.now(), data: (data as any) || null };
  return cached.data;
};

export const getShopStatus = async (force = false): Promise<ShopStatus> => {
  const s = await fetchShopSettings(force);
  return computeShopStatus(s);
};
