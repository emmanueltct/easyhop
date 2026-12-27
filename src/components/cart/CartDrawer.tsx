import { useItemImages } from "@/hooks/useItemImages";
import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useCart } from "@/contexts/CartContext";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";

import { Minus, Plus, Trash2, ShoppingBag, CreditCard, CheckCircle2, Smartphone, MapPin, Navigation, BookmarkPlus, Star, AlertCircle, MessageSquarePlus, UserRound, UserRoundPlus, Store, Truck, Package, ChevronLeft, ChevronRight, LoaderCircle, Clock } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { motion, AnimatePresence } from "framer-motion";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { useCommissionCalculator } from "@/hooks/useCommissionCalculator";
import { notifyEvent, shortOrderId } from "@/lib/notify";
import { useShopStatus } from "@/hooks/useShopStatus";
import CartNoteDisplay from "@/components/orders/CartNoteDisplay";
import AddressSearch from "@/components/cart/AddressSearch";
import { mapsReverse, mapsGeocode, mapsRoute, googleMapsLink, type ResolvedPlace } from "@/lib/maps";
import { useOrderFees, applicableFees } from "@/hooks/useOrderFees";
import { usePaymentSettings, useSellerPaymentAccounts, resolvePaymentTarget } from "@/hooks/usePaymentSettings";

const pluralizeUnit = (unit: string, count: number) => {
  if (count <= 1) return unit;
  const lower = unit.trim().toLowerCase();
  if (lower.endsWith("s") || ["kg", "g", "mg", "ml", "l"].includes(lower)) return unit;
  if (/(ch|sh|x|z)$/.test(lower)) return `${unit}es`;
  if (/[^aeiou]y$/.test(lower)) return `${unit.slice(0, -1)}ies`;
  return `${unit}s`;
};

const withPlaceSuffix = (value: string, suffix: string) => {
  const trimmed = value.trim();
  if (!trimmed) return "";
  return trimmed.toLowerCase().endsWith(suffix) ? trimmed : `${trimmed} ${suffix}`;
};

interface SavedAddress {
  id: string;
  label: string;
  address: string;
  description: string;
  lat: number;
  lng: number;
}

interface TransportOption {
  available: boolean;
  message?: string;
  mode_id: string;
  mode_name?: string;
  image_url?: string | null;
  description?: string;
  delivery_mode?: "calculated" | "negotiable";
  distance_cost?: number;
  weight_cost?: number;
  volume_cost?: number;
  legacy_quantity_cost?: number;
  transport_fee?: number;
  weight_kg?: number;
  volume_liters?: number;
  max_weight_kg?: number | null;
  max_volume_liters?: number | null;
  free_delivery?: boolean;
  base_fee?: number;
  handling_fee?: number;
  per_trip_fee?: number;
  trip_count?: number;
  quantity_range_fee?: number;
  quantity_strategy?: "legacy" | "primary_unit" | "sum_unit_ranges" | "highest_unit_range";
  unit_quantities?: Record<string, number>;
  main_transport_fee?: number;
  additional_transports?: { group_key: string; reason: string; mode_id: string; mode_name?: string; image_url?: string | null; selection_required?: boolean; delivery_mode?: "calculated" | "negotiable"; items: { variation_id: string; quantity: number }[]; transport_fee?: number; trip_count?: number; model_options?: { mode_id: string; mode_name: string; image_url?: string | null; description?: string; max_weight_kg?: number | null; max_volume_liters?: number | null; available: boolean; message?: string; delivery_mode?: "calculated" | "negotiable"; transport_fee?: number; trip_count?: number; weight_kg?: number; volume_liters?: number }[] }[];
}

function haversineDistance(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

const MAX_WORDS = 300;
const countWords = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

const NoteButton = ({ itemId, initial, onSave }: { itemId: string; initial: string; onSave: (id: string, note: string) => Promise<void> }) => {
  const [open, setOpen] = useState(false);
  const [val, setVal] = useState(initial);
  useEffect(() => { setVal(initial); }, [initial]);
  const words = countWords(val);
  const over = words > MAX_WORDS;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={initial ? "Edit note" : "Add note"}
          title={initial ? "Edit note for vendor" : "Add note for vendor"}
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors sm:h-9 sm:w-9 sm:rounded-xl ${
            initial
              ? "border-brand-citrus bg-brand-citrus text-brand-ink hover:bg-brand-citrus/85"
              : "border-brand-citrus/60 bg-brand-citrus/20 text-brand-ink hover:bg-brand-citrus/35"
          }`}
        >
          <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-3" align="end">
        <Label className="text-xs font-semibold">{initial ? "Edit note" : "Add note for vendor"}</Label>
        <p className="text-[10px] text-muted-foreground mt-0.5">
          Tell the seller anything specific about this item max {MAX_WORDS} words.
        </p>
        <Textarea
          value={val}
          onChange={(e) => setVal(e.target.value.slice(0, 2400))}
          placeholder="e.g. choose ripe ones, deliver in a plastic bag..."
          rows={4}
          className={`mt-2 text-sm ${over ? "border-destructive focus-visible:ring-destructive" : ""}`}
        />
        <div className="mt-1 flex items-center justify-between text-[10px]">
          <span className="italic text-muted-foreground">Saved as italic 10px under the item</span>
          <span className={over ? "text-destructive font-semibold" : "text-muted-foreground"}>
            {words}/{MAX_WORDS} words
          </span>
        </div>
        <div className="mt-2 flex justify-end gap-2">
          {initial && (
            <Button size="sm" variant="ghost" className="text-destructive" onClick={async () => { await onSave(itemId, ""); setOpen(false); }}>
              Remove
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={() => { setVal(initial); setOpen(false); }}>Cancel</Button>
          <Button
            size="sm"
            disabled={over}
            onClick={async () => {
              if (over) { toast.error(`Notes must be ${MAX_WORDS} words or less`); return; }
              await onSave(itemId, val.trim());
              setOpen(false);
            }}
          >
            Save note
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
};

const CartDrawer = () => {
  const navigate = useNavigate();
  const { cart, isOpen, setIsOpen, itemCount, total, updateQuantity, updatingCartItemIds, updateNote, removeItem, clearCart } = useCart();
  const { status: shopStatus } = useShopStatus();
  const { user } = useAuth();
  type FulfillmentType = "deliver_self" | "deliver_other" | "self_pickup";
  const [fulfillmentType, setFulfillmentType] = useState<FulfillmentType>("deliver_self");
  const [fees, setFees] = useState<any>({
    delivery_mode: "calculated",
    delivery_base_price: 1500, delivery_base_km: 3, delivery_extra_per_km: 300,
    min_order_amount: 0, free_delivery_threshold: 0,
  });
  const [marketName, setMarketName] = useState("");
  const [marketLat, setMarketLat] = useState(0);
  const [marketLng, setMarketLng] = useState(0);

  const [deliveryMode, setDeliveryMode] = useState<"saved" | "current" | "new">("saved");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [deliveryDescription, setDeliveryDescription] = useState("");
  const [additionalDeliveryInstructions, setAdditionalDeliveryInstructions] = useState("");
  const [deliveryLat, setDeliveryLat] = useState<number | null>(null);
  const [deliveryLng, setDeliveryLng] = useState<number | null>(null);
  const [gettingLocation, setGettingLocation] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [manualDistanceKm, setManualDistanceKm] = useState("");
  const [distanceKm, setDistanceKm] = useState(0);
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [selectedSavedAddress, setSelectedSavedAddress] = useState<string>("");
  const [newAddressLabel, setNewAddressLabel] = useState("");
  const [saveNewAddress, setSaveNewAddress] = useState(true);

  const [transportOptions, setTransportOptions] = useState<TransportOption[]>([]);
  const [selectedTransportModeId, setSelectedTransportModeId] = useState("");
  const [transportPlanAcknowledged, setTransportPlanAcknowledged] = useState(false);
  const [transportOptionsError, setTransportOptionsError] = useState<string | null>(null);
  const [transportOptionsLoading, setTransportOptionsLoading] = useState(false);
  const [updatingTransportGroup, setUpdatingTransportGroup] = useState<string | null>(null);
  const [sellerMap, setSellerMap] = useState<Record<string, string>>({});
  const [sellerLockMessages, setSellerLockMessages] = useState<Record<string, string>>({});
  const { calculateCommission, loading: commissionLoading } = useCommissionCalculator();

  useEffect(() => {
    supabase.from("platform_fees").select("*").limit(1).single().then(({ data: feesData }) => {
      if (feesData) setFees({
        delivery_mode: (feesData as any).delivery_mode || "calculated",
        delivery_base_price: (feesData as any).delivery_base_price || 1500,
        delivery_base_km: Number((feesData as any).delivery_base_km || 3),
        delivery_extra_per_km: (feesData as any).delivery_extra_per_km || 300,
        min_order_amount: (feesData as any).min_order_amount || 0,
        free_delivery_threshold: Number((feesData as any).free_delivery_threshold || 0),
      });
    });
  }, []);

  useEffect(() => {
    if (cart?.market_id) {
      supabase.from("markets").select("name, lat, lng").eq("id", cart.market_id).maybeSingle().then(({ data }) => {
        setMarketName(data?.name || cart.market_id);
        setMarketLat(Number(data?.lat) || 0);
        setMarketLng(Number(data?.lng) || 0);
      });
      // Resolve seller IDs for each item via variation_id -> listing -> seller
      const variationIds = [...new Set(cart.items.map(i => i.variation_id).filter(Boolean))];
      if (variationIds.length > 0) {
        supabase.from("product_variations").select("id, listing_id")
          .in("id", variationIds)
          .then(async ({ data: variations }) => {
            const listingIds = [...new Set((variations || []).map((v: any) => v.listing_id).filter(Boolean))];
            if (listingIds.length === 0) { setSellerMap({}); return; }
            const { data: listings } = await supabase.from("product_market_listings").select("id, product_id, seller_id").in("id", listingIds);
            const listingMap: Record<string, string> = {};
            (listings || []).forEach((l: any) => { listingMap[l.id] = l.seller_id; });
            const map: Record<string, string> = {};
            (variations || []).forEach((v: any) => {
              if (listingMap[v.listing_id]) {
                // Map by variation_id for unique seller per item
                map[v.id] = listingMap[v.listing_id];
              }
            });
            setSellerMap(map);
          });
      }
    }
  }, [cart?.market_id, cart?.items.length]);

  useEffect(() => {
    const sellerIds = [...new Set(Object.values(sellerMap))];
    if (sellerIds.length === 0) {
      setSellerLockMessages({});
      return;
    }
    let active = true;
    (supabase as any).from("cart_purchase_locks").select("seller_id, message").in("seller_id", sellerIds)
      .then(({ data, error }: any) => {
        if (!active) return;
        if (error) {
          setSellerLockMessages({});
          return;
        }
        const messages: Record<string, string> = {};
        (data || []).forEach((lock: any) => { messages[lock.seller_id] = lock.message; });
        setSellerLockMessages(messages);
      });
    return () => { active = false; };
  }, [sellerMap]);

  // Fetch saved addresses
  useEffect(() => {
    if (user) {
      supabase.from("delivery_addresses").select("*").eq("user_id", user.id).order("created_at", { ascending: false })
        .then(({ data }) => setSavedAddresses((data as any) || []));
    }
  }, [user]);

  const [calculatingDistance, setCalculatingDistance] = useState(false);
  const [distanceError, setDistanceError] = useState<string | null>(null);
  const [quoteId, setQuoteId] = useState<string | null>(null);
  const [durationMin, setDurationMin] = useState<number | null>(null);
  const [locationSource, setLocationSource] = useState<string>("");
  const [formattedAddress, setFormattedAddress] = useState("");
  const routeReq = useState({ n: 0 })[0];

  // Google Maps driving distance (market -> customer). No straight-line fallback.
  const calculateRoute = async (lat: number, lng: number) => {
    if (!cart?.market_id) return;
    const n = ++routeReq.n;
    setCalculatingDistance(true);
    setDistanceError(null);
    setQuoteId(null);
    try {
      const r = await mapsRoute(cart.market_id, lat, lng);
      if (n !== routeReq.n) return;
      setDistanceKm(r.distance_km);
      setDurationMin(r.duration_minutes);
      setQuoteId(r.quote_id);
    } catch (e: any) {
      if (n !== routeReq.n) return;
      setDistanceKm(0); setDurationMin(null);
      setDistanceError(e?.message || "Could not calculate the driving distance.");
    } finally {
      if (n === routeReq.n) setCalculatingDistance(false);
    }
  };

  useEffect(() => {
    if (deliveryLat != null && deliveryLng != null && cart?.market_id) {
      calculateRoute(deliveryLat, deliveryLng);
    } else {
      routeReq.n++;
      setDistanceKm(0); setQuoteId(null); setDurationMin(null); setDistanceError(null); setCalculatingDistance(false);
    }
  }, [deliveryLat, deliveryLng, cart?.market_id]);

  useEffect(() => {
    let cancelled = false;
    const loadTransportOptions = async () => {
      if (!quoteId || !cart?.market_id) { setTransportOptions([]); setSelectedTransportModeId(""); setTransportOptionsError(null); setTransportOptionsLoading(false); return; }
      const snapshot = cart.items.map(item => ({ variation_id: item.variation_id, quantity: item.quantity }));
      setTransportOptionsLoading(true);
      try {
        const { data, error } = await supabase.rpc("get_transport_options", {
          p_market_id: cart.market_id, p_quote_id: quoteId, p_subtotal: total, p_cart_snapshot: snapshot,
          p_transport_selections: {},
        });
        if (cancelled) return;
        if (error) { setTransportOptions([]); setTransportOptionsError(error.message); return; }
        const options = Array.isArray(data) ? data as unknown as TransportOption[] : [];
        setTransportPlanAcknowledged(false);
        setTransportOptions(options);
        setTransportOptionsError(null);
        setSelectedTransportModeId(current => options.some(o => o.mode_id === current && o.available)
          ? current : options.find(o => o.available)?.mode_id || "");
      } catch (error) {
        if (!cancelled) {
          setTransportOptions([]);
          setTransportOptionsError(error instanceof Error ? error.message : "Could not load delivery choices. Please retry your address.");
        }
      } finally {
        if (!cancelled) setTransportOptionsLoading(false);
      }
    };
    void loadTransportOptions();
    return () => { cancelled = true; };
  }, [quoteId, cart?.market_id, cart?.items, total]);

  const selectedTransportOption = transportOptions.find(o => o.mode_id === selectedTransportModeId && o.available);
  const freeDeliveryActive = Boolean(selectedTransportOption?.free_delivery);
  const negotiableDelivery = fulfillmentType !== "self_pickup" && selectedTransportOption?.delivery_mode === "negotiable";
  const additionalPlanGroups = selectedTransportOption?.additional_transports?.filter(group => group.group_key !== "main") || [];
  const productTransportSelectionPending = additionalPlanGroups.some(group => group.selection_required);
  const transportFee = negotiableDelivery ? 0 : Number(selectedTransportOption?.transport_fee || 0);

  const chooseProductTransport = async (groupKey: string, modeId: string) => {
    if (!cart || !quoteId || !selectedTransportOption) return;
    const selections = Object.fromEntries(
      (selectedTransportOption.additional_transports || [])
        .filter(group => group.group_key !== "main")
        .filter(group => !group.selection_required)
        .map(group => [group.group_key, group.mode_id]),
    );
    selections[groupKey] = modeId;
    setUpdatingTransportGroup(groupKey);
    try {
      const { data, error } = await supabase.rpc("get_transport_options", {
        p_market_id: cart.market_id,
        p_quote_id: quoteId,
        p_subtotal: total,
        p_cart_snapshot: cart.items.map(item => ({ variation_id: item.variation_id, quantity: item.quantity })),
        p_transport_selections: selections,
      });
      if (error) throw error;
      const options = Array.isArray(data) ? data as unknown as TransportOption[] : [];
      const updatedOption = options.find(option => option.mode_id === selectedTransportModeId);
      if (!updatedOption?.available) throw new Error(updatedOption?.message || "That transport model cannot carry this product group.");
      setTransportOptions(options);
      setTransportPlanAcknowledged(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update the product-specific transport.");
    } finally {
      setUpdatingTransportGroup(null);
    }
  };

  const chooseMainTransport = async (modeId: string) => {
    if (!cart || !quoteId) return;
    const currentOption = transportOptions.find(option => option.mode_id === selectedTransportModeId);
    const selections = Object.fromEntries((currentOption?.additional_transports || [])
      .filter(group => group.group_key !== "main" && !group.selection_required)
      .map(group => [group.group_key, group.mode_id]));
    setUpdatingTransportGroup("main");
    try {
      const { data, error } = await supabase.rpc("get_transport_options", {
        p_market_id: cart.market_id,
        p_quote_id: quoteId,
        p_subtotal: total,
        p_cart_snapshot: cart.items.map(item => ({ variation_id: item.variation_id, quantity: item.quantity })),
        p_transport_selections: selections,
      });
      if (error) throw error;
      const options = Array.isArray(data) ? data as unknown as TransportOption[] : [];
      const updatedOption = options.find(option => option.mode_id === modeId && option.available);
      if (!updatedOption) throw new Error("That delivery mode is no longer available for this order. Refresh delivery choices and try again.");
      setTransportOptions(options);
      setSelectedTransportModeId(modeId);
      setTransportPlanAcknowledged(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not recalculate delivery charges.");
    } finally {
      setUpdatingTransportGroup(null);
    }
  };

  // Commission calculation pass unit prices + sellerId for per-product calculation
  const perItemData = cart?.items.map(i => ({
    unitPrice: i.unit_price,
    quantity: i.quantity,
    productId: i.product_id,
    variationId: i.variation_id,
    productName: i.product_name,
    unit: i.unit,
    unitQuantity: i.unit_quantity,
    sellerId: sellerMap[i.variation_id] || sellerMap[i.product_id] || null,
    priceIncludesCommission: true,
  })) || [];
  const commissionResult = calculateCommission(total, cart?.market_id, perItemData);
  const commissionAmount = commissionResult.totalCommission;
  // Commission visibility depends on mode
  const buyerCommission = commissionResult.commissionMode === "buyer" ? commissionAmount
    : commissionResult.commissionMode === "shared" ? Math.round(commissionAmount * commissionResult.buyerShare / 100)
    : 0; // seller and embedded modes: buyer pays nothing extra (embedded is already in product price)
  const showCommissionToBuyer = commissionResult.commissionMode === "buyer" || commissionResult.commissionMode === "shared";
  const { fees: orderFeeTypes } = useOrderFees();
  const isDeliveryChoice = fulfillmentType !== "self_pickup";
  const activeExtraFees = applicableFees(orderFeeTypes, isDeliveryChoice);
  const extraFeesTotal = activeExtraFees.reduce((s, f) => s + f.amount, 0);
  const effectiveTransport = isDeliveryChoice ? transportFee : 0;
  const grandTotal = total + effectiveTransport + buyerCommission + extraFeesTotal;
  const cartTotalBeforeDelivery = total + buyerCommission + extraFeesTotal;

  const cartSellerIds = (cart?.items || []).map(i => sellerMap[i.variation_id] || sellerMap[i.product_id]).filter(Boolean) as string[];
  const { settings: paymentSettings } = usePaymentSettings();
  const sellerAccounts = useSellerPaymentAccounts(cartSellerIds);
  const paymentTarget = resolvePaymentTarget(paymentSettings, sellerAccounts, cartSellerIds);

  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [paymentTxId, setPaymentTxId] = useState("");
  const [paymentAmount, setPaymentAmount] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [successOpen, setSuccessOpen] = useState(false);
  const [recipientName, setRecipientName] = useState("");
  const [recipientPhone, setRecipientPhone] = useState("");
  const [pickupNote, setPickupNote] = useState("");
  const [checkoutStage, setCheckoutStage] = useState<"order" | "method" | "address" | "delivery" | "payment">("order");
  const [lastOrderShort, setLastOrderShort] = useState("");
  const [successEta, setSuccessEta] = useState<{ minutes: number | null; pickup: boolean; market: string } | null>(null);
  const checkoutScrollRef = useRef<HTMLDivElement>(null);
  const [cartItemsPage, setCartItemsPage] = useState(1);
  const cartItemsPerPage = 4;
  const cartItemCount = cart?.items.length || 0;
  const cartTotalQuantity = cart?.items.reduce((sum, item) => sum + item.quantity, 0) || 0;
  const cartItemsPageCount = Math.max(1, Math.ceil(cartItemCount / cartItemsPerPage));
  const currentCartItemsPage = Math.min(cartItemsPage, cartItemsPageCount);
  const visibleCartItems = (cart?.items || []).slice(
    (currentCartItemsPage - 1) * cartItemsPerPage,
    currentCartItemsPage * cartItemsPerPage,
  );
  // Structured Rwandan address parts (used for "current location" and "different location")
  const [addrDistrict, setAddrDistrict] = useState("");
  const [addrSector, setAddrSector] = useState("");
  const [addrCell, setAddrCell] = useState("");
  const [addrVillage, setAddrVillage] = useState("");
  const [addrStreet, setAddrStreet] = useState("");

  const needsStructuredAddress =
    (fulfillmentType === "deliver_self" || fulfillmentType === "deliver_other") &&
    (deliveryMode === "current" || deliveryMode === "new");

  const structuredAddress = [
    addrStreet,
    withPlaceSuffix(addrVillage, "village"),
    withPlaceSuffix(addrCell, "cell"),
    withPlaceSuffix(addrSector, "sector"),
    withPlaceSuffix(addrDistrict, "district"),
  ]
    .filter(Boolean)
    .join(", ");

  const finalDeliveryAddress = needsStructuredAddress
    ? [structuredAddress, deliveryAddress.trim() ? `(GPS: ${deliveryAddress.trim()})` : ""].filter(Boolean).join(" ")
    : deliveryAddress.trim();


  /** Apply a Google-resolved place: coordinates become the source of truth. */
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
  const applyPlace = (p: ResolvedPlace, source: string, overwrite = true) => {
    // For GPS, the reverse-geocoded point is only used for the address text; coordinates stay exact.
    if (source !== "gps") {
      setDeliveryLat(Number(p.lat));
      setDeliveryLng(Number(p.lng));
      setGpsAccuracy(null);
    }
    setLocationSource(source);
    setFormattedAddress(p.formatted_address || "");
    setDeliveryAddress(p.formatted_address || `${p.lat}, ${p.lng}`);
    const set = (fn: (f: (prev: string) => string) => void, v?: string) => {
      if (!v) return;
      fn(prev => (overwrite || !prev.trim()) ? v : prev);
    };
    set(setAddrDistrict, p.parts?.district);
    set(setAddrSector, p.parts?.sector);
    set(setAddrCell, p.parts?.cell);
    set(setAddrVillage, p.parts?.village);
    set(setAddrStreet, p.parts?.street || p.name);
  };

  /** Geocode a manually typed address when no coordinates exist yet. */
  const geocodeTyped = async () => {
    if (deliveryLat != null || !addrStreet.trim()) return;
    const q = [addrStreet, addrVillage, addrCell, addrSector, addrDistrict, "Rwanda"].filter(s => s && s.trim()).join(", ");
    try {
      const r = await mapsGeocode(q);
      if (r.found) applyPlace(r, "manual_geocoded", false);
    } catch { /* user can still search or share location */ }
  };

  const getCurrentLocation = async () => {
    setGettingLocation(true);
    setLocationError(null);
    try {
      if (!navigator.geolocation) {
        throw new Error("Location is not supported on this device. Please search your address instead.");
      }
      // Fresh, high-accuracy device GPS only never a cached, IP or default position.
      const pos = await new Promise<GeolocationPosition>((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 20000,
          maximumAge: 0,
        })
      );
      const lat = pos.coords.latitude;
      const lng = pos.coords.longitude;
      setGpsAccuracy(pos.coords.accuracy ?? null);
      const exact = () => { setDeliveryLat(lat); setDeliveryLng(lng); setLocationSource("gps"); };
      exact();
      try {
        const r = await mapsReverse(lat, lng);
        if (r.found) applyPlace(r, "gps", false);
        else setDeliveryAddress(`${lat.toFixed(5)}, ${lng.toFixed(5)}`);
      } catch {
        setDeliveryAddress(`${lat.toFixed(5)}, ${lng.toFixed(5)}`);
      }
      // Reverse geocoding returns the nearest address point keep the exact device coordinates.
      exact();
      setLocationError(null);

    } catch (err: any) {
      let message = "Could not get your location.";
      if (err?.code === 1) message = "Location permission denied. Please allow location access in your browser settings.";
      else if (err?.code === 2) message = "Location unavailable. Your device could not determine its position.";
      else if (err?.code === 3) message = "Location request timed out. Please try again or enter your address manually.";
      else if (err?.message) message = err.message;
      setLocationError(message);
      toast.error(message);
    }
    setGettingLocation(false);
  };

  const handleCheckout = () => {
    if (!user) { toast.error("Please sign in to checkout"); return; }
    if (!cart || cart.items.length === 0) return;
    if (fees.min_order_amount > 0 && total < fees.min_order_amount) {
      toast.error(`Minimum order amount is ${fees.min_order_amount.toLocaleString()} RWF`);
      return;
    }
    setDeliveryMode(savedAddresses.length > 0 ? "saved" : "current");
    setDeliveryAddress("");
    setDeliveryDescription("");
    setAdditionalDeliveryInstructions("");
    setDeliveryLat(null);
    setDeliveryLng(null);
    setSelectedSavedAddress("");
    setNewAddressLabel("");
    setLocationError(null);
    setManualDistanceKm("");
    setLocationSource(""); setFormattedAddress("");
    setFulfillmentType("deliver_self");
    setRecipientName("");
    setRecipientPhone("");
    setPickupNote("");
    setCartItemsPage(1);
    setAddrDistrict("");
    setAddrSector("");
    setAddrCell("");
    setAddrVillage("");
    setAddrStreet("");
    setCheckoutStage("order");
    setLastOrderShort("");
    setSuccessEta(null);
    setCheckoutOpen(true);
    setPaymentTxId("");
    setPaymentAmount("");
  };

  /** Validates only the address fields before moving on to delivery choices. */
  const validateAddressStep = (): string | null => {
    const requiresAddress = fulfillmentType === "deliver_self" || fulfillmentType === "deliver_other";
    if (!requiresAddress) return null;
    if (needsStructuredAddress) {
      if (!addrDistrict.trim()) return "Please enter your District";
      if (!addrSector.trim()) return "Please enter your Sector";
      if (!addrStreet.trim()) return "Please enter your street address or nearest landmark";
      if (!deliveryDescription.trim()) return "Please describe the location to help the driver find you";
    } else if (!deliveryAddress.trim()) {
      return "Please set your delivery address";
    }
    return null;
  };

  /** Validates delivery details including the chosen delivery option. Returns an error message or null. */
  const validateDelivery = (): string | null => {
    const transportPaidOnDelivery = selectedTransportOption?.delivery_mode === "negotiable";
    const requiresAddress = fulfillmentType === "deliver_self" || fulfillmentType === "deliver_other";
    if (requiresAddress) {
      if (needsStructuredAddress) {
        if (!addrDistrict.trim()) return "Please enter your District";
        if (!addrSector.trim()) return "Please enter your Sector";
        // Cell and Village are optional

        if (!addrStreet.trim()) return "Please enter your street address or nearest landmark";
        if (!deliveryDescription.trim()) return "Please describe the location to help the driver find you";
      } else if (!deliveryAddress.trim()) {
        return "Please set your delivery address";
      }
      if (!transportPaidOnDelivery && deliveryMode === "new" && !deliveryDescription.trim()) {
        return "Please provide a location description to help the driver find you";
      }
    }
    if (fulfillmentType === "deliver_other" && (!recipientName.trim() || !recipientPhone.trim())) {
      return "Please provide the recipient's name and phone";
    }
    if (requiresAddress) {
      if (deliveryLat == null || deliveryLng == null) return "Please share your location or pick your address from the Google Maps search so we can calculate delivery";
      if (calculatingDistance) return "Please wait we're calculating the delivery fee for your location";
      if (transportOptionsLoading) return "Please wait while we load available delivery choices";
      if (updatingTransportGroup) return "Please wait while we recalculate the selected product-specific transport";
      if (distanceError || !quoteId) return distanceError || "Delivery distance is not calculated yet. Please retry or choose another location.";
      if (transportOptionsLoading) return "Loading delivery choices. Please wait a moment.";
      if (transportOptionsError) return transportOptionsError;
      if (!selectedTransportOption) return transportOptions.find(o => !o.available)?.message || "No transport option is configured for this market. Please contact support.";
      if (additionalPlanGroups.some(group => group.selection_required)) return "Choose a transport model for every product-specific transport group";
      if (additionalPlanGroups.length > 0 && !transportPlanAcknowledged) return "Please review and accept the proposed additional transport plan";
    }
    return null;
  };

  const addressValidationError = validateAddressStep();
  const deliveryValidationError = validateDelivery();
  const methodValidationError =
    fulfillmentType === "deliver_other" && (!recipientName.trim() || !recipientPhone.trim())
      ? "Please provide the recipient's name and phone"
      : null;

  const stageOrder: Array<"order" | "method" | "address" | "delivery" | "payment"> =
    fulfillmentType === "self_pickup"
      ? ["order", "method", "payment"]
      : ["order", "method", "address", "delivery", "payment"];
  const currentStageIndex = Math.max(0, stageOrder.indexOf(checkoutStage));
  const stageMeta: Record<"order" | "method" | "address" | "delivery" | "payment", { short: string; hint: string; icon: typeof ShoppingBag }> = {
    order: { short: "Order", hint: "Review your order", icon: ShoppingBag },
    method: { short: "Method", hint: "Choose how to receive it", icon: Truck },
    address: { short: "Address", hint: "Delivery address", icon: MapPin },
    delivery: { short: "Deliver", hint: "Choose delivery options", icon: Package },
    payment: { short: "Pay", hint: "Review summary & pay", icon: CreditCard },
  };

  useEffect(() => {
    checkoutScrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  }, [checkoutStage]);

  const advanceCheckout = () => {
    if (checkoutStage === "order") {
      setCheckoutStage("method");
      return;
    }
    if (checkoutStage === "method") {
      if (methodValidationError) {
        toast.error(methodValidationError);
        return;
      }
      setCheckoutStage(fulfillmentType === "self_pickup" ? "payment" : "address");
      return;
    }
    if (checkoutStage === "address") {
      if (addressValidationError) {
        toast.error(addressValidationError);
        return;
      }
      setCheckoutStage("delivery");
      return;
    }
    if (checkoutStage === "delivery") {
      const err = validateDelivery();
      if (err) {
        toast.error(err);
        return;
      }
      setCheckoutStage("payment");
    }
  };

  const goBackStage = () => {
    if (checkoutStage === "order") {
      setCheckoutOpen(false);
      return;
    }
    if (checkoutStage === "payment") {
      setCheckoutStage(fulfillmentType === "self_pickup" ? "method" : "delivery");
      return;
    }
    if (checkoutStage === "delivery") {
      setCheckoutStage("address");
      return;
    }
    if (checkoutStage === "address") {
      setCheckoutStage("method");
      return;
    }
    setCheckoutStage("order");
  };

  const handleConfirmPayment = async () => {
    if (submitting) return; // guard against duplicate order / payment submissions
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      toast.error("You're offline", {
        description: "An internet connection is required to place an order. Your cart and details are saved try again once you're back online.",
      });
      return;
    }
    const deliveryError = validateDelivery();
    if (deliveryError) {
      setCheckoutStage(
        fulfillmentType === "deliver_other" && (!recipientName.trim() || !recipientPhone.trim())
          ? "method"
          : fulfillmentType === "self_pickup"
            ? "method"
            : "delivery",
      );
      toast.error(deliveryError);
      return;
    }

    if (!paymentTxId.trim()) { toast.error("Please enter the transaction ID"); return; }
    if (!paymentAmount.trim() || isNaN(Number(paymentAmount))) { toast.error("Please enter a valid amount"); return; }

    const paidAmount = Number(paymentAmount);
    if (paidAmount !== grandTotal) {
      toast.error(`Payment amount (${paidAmount.toLocaleString()} RWF) does not match the total (${grandTotal.toLocaleString()} RWF). Please enter the exact amount.`);
      return;
    }
    if (!cart || !user) return;

    setSubmitting(true);
    try {
      const snapshot = cart.items.map(item => ({
        product_id: item.product_id,
        product_name: item.product_name,
        variation_id: item.variation_id,
        quantity: item.quantity,
        unit_price: item.unit_price,
        unit: item.unit,
        unit_quantity: item.unit_quantity,
        seller_id: sellerMap[item.variation_id] || sellerMap[item.product_id] || null,
        note: item.note || null,
        image_url: getItemImage(item),
      }));

      const finalLat = deliveryLat;
      const finalLng = deliveryLng;
      const finalDistance = distanceKm;
      const isDelivery = fulfillmentType !== "self_pickup";

      // Save new address if requested
      if (deliveryMode === "new" && saveNewAddress && finalDeliveryAddress && user) {
        await supabase.from("delivery_addresses").insert({
          user_id: user.id,
          label: newAddressLabel.trim() || "My Address",
          address: finalDeliveryAddress,
          description: deliveryDescription.trim(),
          lat: finalLat || 0,
          lng: finalLng || 0,
        });
      }

      if (isDelivery && (!selectedTransportModeId || !selectedTransportOption)) {
        toast.error(transportOptions.find(o => !o.available)?.message || "No priced transport option is available for this market.");
        setSubmitting(false); return;
      }
      const finalTransport = isDelivery ? transportFee : 0;
      const finalDistanceCost = isDelivery ? Number(selectedTransportOption?.distance_cost || 0) : 0;
      const finalQuantityFee = isDelivery
        ? Number(selectedTransportOption?.weight_cost || 0) + Number(selectedTransportOption?.volume_cost || 0) + Number(selectedTransportOption?.legacy_quantity_cost || 0) + Number(selectedTransportOption?.quantity_range_fee || 0)
        : 0;
      const finalGrand = total + finalTransport + buyerCommission + extraFeesTotal;
      if (finalGrand !== grandTotal || paidAmount !== finalGrand) {
        toast.error("Your total changed. Please review the updated amount and try again.");
        setSubmitting(false); return;
      }

      const commissionSnapshot = {
        commission_mode: commissionResult.commissionMode,
        calculation_method: commissionResult.calculationMethod,
        base_value: commissionResult.baseValue,
        total_commission: commissionResult.totalCommission,
        agent_commission: commissionResult.agentCommission,
        platform_fee: commissionResult.platformFee,
        buyer_pays: finalGrand,
        seller_receives: commissionResult.sellerReceives,
        agent_percentage: commissionResult.agentPercentage,
        buyer_share: commissionResult.buyerShare,
        seller_share: commissionResult.sellerShare,
        items: commissionResult.items as any,
        applied_rules: commissionResult.appliedRules || [],
      };

      const { data: createdOrder, error } = await supabase.from("orders").insert({
        user_id: user.id,
        market_id: cart.market_id,
        status: "pending_payment",
        total: finalGrand,
        payment_tx_id: paymentTxId.trim(),
        payment_amount: Number(paymentAmount),
        cart_snapshot: snapshot,
        platform_fee: commissionResult.platformFee,
        agent_commission: commissionResult.agentCommission,
        transport_fee: finalTransport,
        distance_cost: finalDistanceCost,
        quantity_fee: finalQuantityFee,
        commission_snapshot: commissionSnapshot,
        delivery_address: finalDeliveryAddress,
        additional_delivery_instructions: isDelivery ? additionalDeliveryInstructions.trim().slice(0, 1000) : "",
        delivery_description: (() => {
          // Include label (e.g. "Home", "Office") so agent/driver can see address type
          let label = "";
          if (deliveryMode === "saved" && selectedSavedAddress) {
            const addr = savedAddresses.find(a => a.id === selectedSavedAddress);
            label = addr?.label || "";
          } else if (deliveryMode === "new") {
            label = newAddressLabel.trim();
          } else if (deliveryMode === "current") {
            label = "Current location";
          }
          const parts: string[] = [];
          if (label) parts.push(`Location: ${label}`);
          if (deliveryDescription.trim()) parts.push(`Directions for the driver: ${deliveryDescription.trim()}`);
          if (additionalDeliveryInstructions.trim()) parts.push(`Additional delivery instructions: ${additionalDeliveryInstructions.trim()}`);
          return parts.join("\n");
        })(),
        delivery_lat: isDelivery ? finalLat : null,
        delivery_lng: isDelivery ? finalLng : null,
        delivery_distance_km: isDelivery ? finalDistance : null,
        delivery_quote_id: isDelivery ? quoteId : null,
        transport_mode_id: isDelivery ? selectedTransportModeId : null,
        delivery_pricing_breakdown: isDelivery ? {
          transport_selections: Object.fromEntries((selectedTransportOption?.additional_transports || [])
            .filter(group => group.group_key !== "main")
            .map(group => [group.group_key, group.mode_id])),
        } : {},
        transport_plan_acknowledged: isDelivery && additionalPlanGroups.length > 0 && transportPlanAcknowledged,
        estimated_delivery_minutes: isDelivery ? durationMin : null,
        subtotal: total,
        address_label: isDelivery ? (deliveryMode === "saved" ? (savedAddresses.find(a => a.id === selectedSavedAddress)?.label || null) : deliveryMode === "new" ? (newAddressLabel.trim() || null) : "Current location") : null,
        district: isDelivery && needsStructuredAddress ? addrDistrict.trim() || null : null,
        sector: isDelivery && needsStructuredAddress ? addrSector.trim() || null : null,
        cell: isDelivery && needsStructuredAddress ? addrCell.trim() || null : null,
        village: isDelivery && needsStructuredAddress ? addrVillage.trim() || null : null,
        street_address: isDelivery && needsStructuredAddress ? addrStreet.trim() || null : null,
        formatted_address: isDelivery ? (formattedAddress || null) : null,
        location_source: isDelivery ? (deliveryMode === "saved" ? "saved_address" : locationSource || "manual") : null,
        google_maps_location_url: isDelivery ? googleMapsLink(finalLat, finalLng) : null,
        fulfillment_type: fulfillmentType,
        recipient_name: fulfillmentType === "deliver_other" ? recipientName.trim() || null : null,
        recipient_phone: fulfillmentType === "deliver_other" ? recipientPhone.trim() || null : null,
        pickup_note: pickupNote.trim() || null,
      } as any).select().single();

      if (error) { toast.error(error.message?.includes("recalculate") || error.message?.includes("out of date") ? error.message : "Failed to create order"); setSubmitting(false); return; }

      const newOrderId = (createdOrder as any)?.id || "";
      const orderShort = newOrderId ? shortOrderId(newOrderId) : "NEW";

      // Buyer: order created, payment awaiting admin verification
      await notifyEvent({
        event_key: "order.created",
        user_ids: [user.id],
        variables: { order_short: orderShort, total: finalGrand.toLocaleString() },
        dedup_key: `order-created-${newOrderId || Date.now()}`,
      });

      // Notify all admins of the new order
      try {
        const { data: adminRoles } = await supabase
          .from("user_roles")
          .select("user_id")
          .eq("role", "admin");
        const adminIds = (adminRoles || []).map((r: any) => r.user_id).filter(Boolean);
        if (adminIds.length) {
          await notifyEvent({
            event_key: "order.created",
            user_ids: adminIds,
            include_roles: ["order_support"],
            variables: { order_short: orderShort, total: finalGrand.toLocaleString() },
            dedup_key: `admin-order-created-${newOrderId || Date.now()}`,
          });
        }
      } catch (e) {
        console.error("admin notify failed", e);
      }

      // Notify sellers whose products are in this order
      try {
        const sellerIds = [
          ...new Set(
            (commissionResult.items as any[])
              .map((it: any) => it.seller_id)
              .filter(Boolean)
          ),
        ] as string[];
        if (sellerIds.length) {
          await notifyEvent({
            event_key: "seller.new_order",
            user_ids: sellerIds,
            variables: {
              order_short: orderShort,
              amount: finalGrand.toLocaleString(),
            },
            dedup_key: `seller-order-${newOrderId || Date.now()}`,
          });
        }
      } catch (e) {
        console.error("seller notify failed", e);
      }

      await clearCart();
      toast.dismiss();
      setSuccessEta({
        minutes: isDelivery && durationMin != null ? Math.max(1, Math.round(durationMin)) : null,
        pickup: !isDelivery,
        market: marketName || "",
      });
      setLastOrderShort(orderShort);
      setCheckoutOpen(false);
      setSuccessOpen(true);
    } catch {
      toast.error("Something went wrong");
    }
    setSubmitting(false);
  };

  // Selected option image -> seller photo -> product image
  const getItemImage = useItemImages(cart?.items);

  const addressFields = (
    <div className="space-y-4 rounded-xl border bg-muted/20 p-3 sm:p-4">
      <p className="text-xs text-muted-foreground">
        Tell us exactly where to bring your order. Fill in your administrative location, then add a landmark
        description so the driver can find the door without calling.
      </p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="checkout-district" className="text-xs">District <span className="text-destructive">*</span></Label>
          <Input id="checkout-district" value={addrDistrict} onChange={e => setAddrDistrict(e.target.value)} placeholder="e.g. Gasabo" className="mt-1 min-h-11" />
        </div>
        <div>
          <Label htmlFor="checkout-sector" className="text-xs">Sector <span className="text-destructive">*</span></Label>
          <Input id="checkout-sector" value={addrSector} onChange={e => setAddrSector(e.target.value)} placeholder="e.g. Kimironko" className="mt-1 min-h-11" />
        </div>
        <div>
          <Label htmlFor="checkout-cell" className="text-xs">Cell <span className="text-muted-foreground">(optional)</span></Label>
          <Input id="checkout-cell" value={addrCell} onChange={e => setAddrCell(e.target.value)} placeholder="e.g. Bibare" className="mt-1 min-h-11" />
        </div>
        <div>
          <Label htmlFor="checkout-village" className="text-xs">Village <span className="text-muted-foreground">(optional)</span></Label>
          <Input id="checkout-village" value={addrVillage} onChange={e => setAddrVillage(e.target.value)} placeholder="e.g. Nyagatovu" className="mt-1 min-h-11" />
        </div>
      </div>
      <div>
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor="checkout-street" className="text-xs">Street address or nearest landmark <span className="text-destructive">*</span></Label>
          <Button type="button" variant="ghost" size="sm" onClick={getCurrentLocation} disabled={gettingLocation} className="h-6 px-2 text-[11px] text-primary">
            {gettingLocation ? (
              <div className="h-3 w-3 animate-spin rounded-full border-2 border-primary border-t-transparent mr-1" />
            ) : (
              <Navigation className="h-3 w-3 mr-1" />
            )}
            Share my location
          </Button>
        </div>
        <Input id="checkout-street" value={addrStreet} onBlur={geocodeTyped} onChange={e => setAddrStreet(e.target.value)} placeholder="e.g. KG 11 Ave, opposite Simba Supermarket" className="mt-1 min-h-11" />
        <p className="mt-1 text-[10px] text-muted-foreground">Auto-filled from Google Maps / GPS you can always edit it.</p>
      </div>

      <div>
        <Label htmlFor="checkout-driver-directions" className="text-xs">Directions for the driver <span className="text-destructive">*</span></Label>
        <Textarea id="checkout-driver-directions" value={deliveryDescription} onChange={e => setDeliveryDescription(e.target.value)} rows={3} placeholder="e.g. Blue gate, third house after the pharmacy. Call when you reach the junction." className="mt-1" />
      </div>
      <div>
        <Label htmlFor="checkout-extra-instructions" className="text-xs">Additional delivery instructions <span className="text-muted-foreground">(optional)</span></Label>
        <Textarea id="checkout-extra-instructions" value={additionalDeliveryInstructions} onChange={e => setAdditionalDeliveryInstructions(e.target.value.slice(0, 1000))} rows={3} maxLength={1000} placeholder="e.g. Keep fragile items upright or call before delivery." className="mt-1" />
        <p className="mt-1 text-[10px] text-muted-foreground">Requests are shared with the delivery team. Availability of special services is not guaranteed.</p>
      </div>
      {structuredAddress && (
        <p className="text-xs text-foreground"><MapPin className="inline h-3 w-3 mr-1 text-primary" />{structuredAddress}</p>
      )}
    </div>
  );


  return (
    <>
      <Sheet open={isOpen} onOpenChange={setIsOpen}>
        <SheetContent
          side="right"
          className="left-[2.5vw] right-auto top-auto bottom-[3dvh] h-[94dvh] w-[95vw] max-w-[95vw] touch-pan-y overscroll-contain overflow-hidden rounded-3xl border p-0 flex flex-col gap-0 bg-background shadow-lift sm:top-0 sm:bottom-0 sm:left-auto sm:right-0 sm:h-[100dvh] sm:max-h-none sm:w-full sm:max-w-md sm:rounded-none sm:border-x sm:border-b lg:max-w-lg"
        >
          {/* Drag handle (mobile) */}
          <div className="flex justify-center pt-3 pb-1 sm:hidden">
            <div className="h-1.5 w-10 rounded-full bg-muted" />
          </div>

          {/* Header */}
          <div className="flex shrink-0 items-center justify-between border-b border-border/60 px-4 pb-3 pt-2 sm:pt-4">
            <div className="w-9" />
            <div className="flex min-w-0 flex-col items-center">
              <SheetTitle className="text-lg font-extrabold leading-tight tracking-tight text-foreground">Your cart</SheetTitle>
              {marketName && (
                <p className="max-w-[200px] truncate text-xs text-muted-foreground">{marketName}</p>
              )}
            </div>
            <div className="w-9" />
          </div>

          {!cart || cart.items.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center text-muted-foreground">
              <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-accent text-primary">
                <ShoppingBag className="h-7 w-7" aria-hidden="true" />
              </span>
              <p className="text-lg font-bold text-foreground">Your cart is empty</p>
              <p className="max-w-xs text-sm">Add items from any market to get started</p>
              <Button
                className="mt-2 rounded-xl"
                onClick={() => { setIsOpen(false); navigate("/products"); }}
              >
                Start shopping
              </Button>
            </div>
          ) : (
            <>
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
              {/* Items meta + Add more */}
              <div className="shrink-0 flex min-w-0 items-center justify-between gap-3 px-4 pb-1 pt-3">
                <div>
                  <p className="text-sm font-bold text-foreground">Your picks</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{itemCount} {itemCount === 1 ? "item" : "items"}</p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-9 shrink-0 rounded-full border-primary/30 bg-background px-4 text-xs font-semibold text-primary shadow-sm hover:bg-primary/5 hover:text-primary sm:px-5 sm:text-sm"
                  onClick={() => {
                    if (cart?.market_id) {
                      setIsOpen(false);
                      navigate(`/markets/${cart.market_id}`);
                    } else {
                      setIsOpen(false);
                    }
                  }}
                >
                  Add items
                </Button>
              </div>

              {/* Items list */}
              <div className="shrink-0 px-3 pb-3 pt-2 sm:px-4">
                <ul className="space-y-3 sm:space-y-4">
                  <AnimatePresence>
                    {cart.items.map((item) => {
                      const img = getItemImage(item);
                      const sellerId = sellerMap[item.variation_id] || sellerMap[item.product_id];
                      const sellerLockMessage = sellerId ? sellerLockMessages[sellerId] : null;
                      const isUpdatingQuantity = updatingCartItemIds.includes(item.id);
                      return (
                        <motion.li
                          key={item.id}
                          layout
                          initial={{ opacity: 0, x: 20 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: -20 }}
                          className="grid min-w-0 grid-cols-[3.5rem_minmax(0,1fr)] items-start gap-x-2.5 gap-y-2 rounded-2xl border border-border/70 bg-card p-2.5 shadow-soft transition-shadow sm:flex sm:items-center sm:gap-3 sm:p-3 sm:hover:shadow-md"
                        >
                          {/* Image */}
                          <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-muted sm:h-20 sm:w-20 sm:rounded-2xl">
                            {img ? (
                              <img src={img} alt={item.product_name} className="h-full w-full object-cover" />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center bg-accent/60 text-primary"><ShoppingBag className="h-5 w-5" aria-hidden="true" /></div>
                            )}
                          </div>
                          {/* Name + stepper */}
                          <div className="flex min-w-0 flex-1 flex-col gap-1.5 sm:gap-2">
                            <p className="line-clamp-2 text-sm font-semibold leading-snug text-foreground sm:text-base">
                              {item.product_name}
                            </p>
                            <p className="text-[11px] leading-snug text-muted-foreground sm:text-xs">
                              Unit price: {item.unit_price.toLocaleString()} RWF / {item.unit_quantity > 1 ? `${item.unit_quantity} ` : ""}{item.unit}
                            </p>
                            <p className="flex min-w-0 items-baseline justify-between gap-2 sm:hidden">
                              <span className="shrink-0 text-[10px] font-medium text-muted-foreground">Line total</span>
                              <span className="whitespace-nowrap text-xs font-bold text-primary">{(item.unit_price * item.quantity).toLocaleString()} RWF</span>
                            </p>
                            {sellerLockMessage && <p className="text-xs font-medium text-destructive">{sellerLockMessage}</p>}
                            <CartNoteDisplay note={item.note} />
                            <div className="flex flex-nowrap items-center gap-1 sm:gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  if (item.quantity <= 1) removeItem(item.id);
                                  else updateQuantity(item.id, item.quantity - 1);
                                }}
                                aria-label="Decrease quantity"
                                title="Decrease quantity"
                                disabled={!!sellerLockMessage || isUpdatingQuantity}
                                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border/80 bg-muted text-foreground/80 transition-colors hover:bg-muted/70 hover:text-foreground disabled:cursor-wait disabled:opacity-60 sm:h-9 sm:w-9 sm:rounded-xl"
                              >
                                {isUpdatingQuantity ? <LoaderCircle className="h-4 w-4 animate-spin text-accent-foreground" /> : <Minus className="h-4 w-4" aria-hidden="true" />}
                              </button>
                              <Input
                                type="number"
                                min={1}
                                value={item.quantity}
                                onChange={(e) => {
                                  const v = parseInt(e.target.value, 10);
                                  if (!sellerLockMessage && !isNaN(v) && v >= 1) updateQuantity(item.id, v);
                                }}
                                onBlur={(e) => {
                                  const v = parseInt(e.target.value, 10);
                                  if (isNaN(v) || v < 1) updateQuantity(item.id, 1);
                                }}
                                className="h-8 w-9 shrink-0 rounded-lg border-border/70 bg-card px-0 text-center text-xs font-semibold text-foreground [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none sm:h-9 sm:w-16 sm:rounded-xl sm:px-1 sm:text-sm"
                                aria-label="Quantity"
                                title="Quantity"
                                disabled={!!sellerLockMessage || isUpdatingQuantity}
                              />
                              <button
                                type="button"
                                onClick={() => updateQuantity(item.id, item.quantity + 1)}
                                aria-label="Increase quantity"
                                title="Increase quantity"
                                disabled={!!sellerLockMessage || isUpdatingQuantity}
                                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-primary bg-primary text-primary-foreground shadow-soft transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-40 sm:h-9 sm:w-9 sm:rounded-xl"
                              >
                                {isUpdatingQuantity ? <LoaderCircle className="h-4 w-4 animate-spin text-primary-foreground" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
                              </button>
                              <NoteButton itemId={item.id} initial={item.note || ""} onSave={updateNote} />
                              <button
                                type="button"
                                onClick={() => removeItem(item.id)}
                                aria-label="Remove item"
                                title="Remove item"
                                disabled={isUpdatingQuantity}
                                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-destructive/30 bg-destructive/10 text-destructive transition-colors hover:bg-destructive/20 disabled:opacity-40 sm:hidden"
                              >
                                {isUpdatingQuantity ? <LoaderCircle className="h-4 w-4 animate-spin text-destructive" /> : <Trash2 className="h-4 w-4" aria-hidden="true" />}
                              </button>
                            </div>
                          </div>
                          {/* Price + delete */}
                          <div className="hidden shrink-0 flex-col items-end gap-2 sm:flex">
                            <p className="whitespace-nowrap text-right text-sm font-semibold text-foreground sm:text-base">
                              <span className="block text-[10px] font-normal text-muted-foreground">Line total</span>
                              RWF {(item.unit_price * item.quantity).toLocaleString()}
                            </p>
                            <button
                              type="button"
                              onClick={() => removeItem(item.id)}
                              aria-label="Remove item"
                              title="Remove item"
                              disabled={isUpdatingQuantity}
                              className="flex h-8 w-8 items-center justify-center rounded-lg text-destructive/80 transition-colors hover:bg-destructive/10 hover:text-destructive disabled:opacity-40"
                            >
                              {isUpdatingQuantity ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                            </button>
                          </div>
                        </motion.li>
                      );
                    })}
                  </AnimatePresence>
                </ul>
              </div>

                <div className="px-3 pb-4 pt-1 sm:px-4">
                <div className="min-w-0 space-y-1.5 rounded-2xl border border-border/70 bg-card p-3 text-xs shadow-soft sm:space-y-2 sm:p-4 sm:text-sm">
                  <div className="flex min-w-0 items-center justify-between gap-2 text-muted-foreground">
                    <span className="min-w-0">Subtotal ({itemCount} {itemCount === 1 ? "item" : "items"})</span>
                    <span className="shrink-0 whitespace-nowrap font-medium text-foreground">{total.toLocaleString()} RWF</span>
                  </div>
                  {showCommissionToBuyer && buyerCommission > 0 && (
                    <div className="flex justify-between text-muted-foreground">
                      <span>Service Fee{commissionResult.commissionMode === "shared" ? " (your share)" : ""}</span>
                      <span>{buyerCommission.toLocaleString()} RWF</span>
                    </div>
                  )}
                  <div className="rounded-lg bg-muted/50 px-2.5 py-2 text-[11px] leading-snug text-muted-foreground sm:text-xs">Delivery fee is calculated after you provide a delivery address.</div>
                  {activeExtraFees.map(f => (
                    <div key={f.id} className="flex min-w-0 justify-between gap-2 text-muted-foreground"><span className="min-w-0 [overflow-wrap:anywhere]">{f.name}</span><span className="shrink-0 whitespace-nowrap">{f.amount.toLocaleString()} RWF</span></div>
                  ))}
                  <div className="mt-1 flex min-w-0 items-center justify-between gap-2 border-t pt-2">
                    <span className="min-w-0 text-sm font-bold text-foreground sm:text-base">Total before delivery</span>
                    <span className="shrink-0 whitespace-nowrap text-base font-extrabold text-primary sm:text-lg">
                      {cartTotalBeforeDelivery.toLocaleString()} RWF
                    </span>
                  </div>
                </div>

                <p className="mt-2 [overflow-wrap:anywhere] text-[11px] leading-snug text-muted-foreground sm:text-xs sm:leading-relaxed">
                  By continuing, you agree to share your cart, profile name and phone number with the
                  business so it can confirm your order and total price, including any tax, fees and
                  discounts
                </p>
                {fees.min_order_amount > 0 && total < fees.min_order_amount && (
                  <p className="mt-1 text-xs text-destructive">
                    Minimum order: {fees.min_order_amount.toLocaleString()} RWF
                  </p>
                )}
                </div>
              </div>

              {/* Pinned action bar — always visible */}
              <div className="shrink-0 border-t border-border/70 bg-background px-3 pb-[calc(0.625rem+env(safe-area-inset-bottom))] pt-2.5 shadow-[0_-8px_20px_-14px_rgba(21,40,31,0.35)] sm:px-4 sm:pb-4 sm:pt-3">
                <div className="flex flex-col gap-3">
                  <Button
                    size="lg"
                    className="h-11 w-full rounded-xl bg-primary text-[13px] font-bold shadow-card transition-transform active:scale-[0.99] sm:text-sm"
                    onClick={handleCheckout}
                    disabled={fees.min_order_amount > 0 && total < fees.min_order_amount}
                  >
                    Continue to delivery · {cartTotalBeforeDelivery.toLocaleString()} RWF
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="mx-auto h-7 rounded-full px-5 text-[11px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                    onClick={clearCart}
                  >
                    Clear cart
                  </Button>
                </div>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      {/* Checkout Dialog */}
      <Dialog open={checkoutOpen} onOpenChange={setCheckoutOpen}>
        <DialogContent className="flex max-h-[94dvh] w-[calc(100vw-1rem)] max-w-2xl flex-col overflow-hidden rounded-3xl border-border/70 p-0 shadow-lift sm:max-h-[90dvh]">
          <div className="relative shrink-0 overflow-hidden border-b border-border/70 bg-gradient-to-br from-accent via-background to-background px-3 pb-3.5 pt-3 pr-12 sm:px-6 sm:pb-5 sm:pt-5 sm:pr-14">
            <div className="pointer-events-none absolute -right-10 -top-16 h-36 w-36 rounded-full bg-brand-citrus/25 blur-2xl" aria-hidden="true" />
            <DialogHeader className="relative text-left">
              <DialogTitle className="flex items-center gap-2.5 text-xl font-extrabold tracking-tight">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-soft">
                  <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="flex items-center gap-2">
                  Checkout
                  <span className="rounded-full border border-primary/15 bg-card px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.14em] text-primary shadow-soft">
                    Secure
                  </span>
                </span>
              </DialogTitle>
              <DialogDescription className="text-xs sm:text-sm">
                Step {currentStageIndex + 1} of {stageOrder.length} · {stageMeta[checkoutStage].hint}
              </DialogDescription>
            </DialogHeader>
            <ol className="relative mt-3.5 flex items-start sm:mt-4" aria-label="Checkout steps">
              {stageOrder.map((key, index) => {
                const meta = stageMeta[key];
                const Icon = meta.icon;
                const state = index < currentStageIndex ? "done" : index === currentStageIndex ? "current" : "todo";
                return (
                  <li
                    key={key}
                    className="relative flex min-w-0 flex-1 flex-col items-center gap-1"
                    aria-current={state === "current" ? "step" : undefined}
                  >
                    {index < stageOrder.length - 1 && (
                      <span className="absolute left-[calc(50%+1.25rem)] right-[calc(-50%+1.25rem)] top-3 h-1 overflow-hidden rounded-full bg-border/70 sm:top-3.5">
                        <span className={`block h-full rounded-full bg-primary transition-all duration-500 ${index < currentStageIndex ? "w-full" : "w-0"}`} />
                      </span>
                    )}
                    <span
                      className={`relative z-10 flex h-7 w-7 items-center justify-center rounded-full border transition-all duration-300 sm:h-8 sm:w-8 ${
                        state === "done"
                          ? "border-primary bg-primary text-primary-foreground"
                          : state === "current"
                            ? "border-primary bg-card text-primary shadow-soft ring-4 ring-primary/10"
                            : "border-border bg-background text-muted-foreground"
                      }`}
                    >
                      {state === "done" ? <CheckCircle2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" /> : <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />}
                    </span>
                    <span
                      className={`whitespace-nowrap text-[10px] font-semibold transition-colors sm:text-xs ${
                        state === "current" ? "text-foreground" : state === "done" ? "text-primary" : "text-muted-foreground"
                      }`}
                    >
                      {meta.short}
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>
          <div ref={checkoutScrollRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain scroll-smooth px-3 py-3.5 pb-5 sm:px-6 sm:py-5">
          <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={checkoutStage}
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -24 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-4 sm:space-y-5"
          >
            {checkoutStage === "order" && (
            <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-2xl border border-border/70 bg-card p-3.5 shadow-soft">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent text-primary"><ShoppingBag className="h-5 w-5" aria-hidden="true" /></span>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-foreground">Review your order</h3>
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">Check the items and quantities from {marketName || "your market"} before choosing how to receive them.</p>
              </div>
            </div>
            <section className="overflow-hidden rounded-2xl border border-border/70 bg-card shadow-soft">
              <div className="border-b px-3 py-3 sm:px-4">
                <h3 className="text-sm font-semibold leading-snug text-foreground sm:text-base">Order from: {marketName || "Market"}</h3>
                <p className="mt-1 text-xs text-muted-foreground">{cartTotalQuantity} {cartTotalQuantity === 1 ? "item" : "items"} in your cart</p>
              </div>
              <div className="grid grid-cols-[minmax(0,1fr)_auto] border-b bg-muted/30 px-3 py-2 text-xs font-medium text-muted-foreground sm:px-4">
                <span>Product</span>
                <span className="text-right">Quantity</span>
              </div>
              <div className="divide-y">
                {visibleCartItems.map(item => (
                  <div key={item.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-3 py-3 text-sm sm:gap-3 sm:px-4">
                    <span className="flex min-w-0 items-center gap-2 sm:gap-2.5">
                      {getItemImage(item) ? <img src={getItemImage(item)!} alt="" className="h-10 w-10 shrink-0 rounded-lg object-cover sm:h-11 sm:w-11" /> : <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground sm:h-11 sm:w-11"><ShoppingBag className="h-4 w-4" aria-hidden="true" /></span>}
                      <span className="min-w-0 text-foreground [overflow-wrap:anywhere]">
                        <span className="block text-[13px] font-medium leading-snug sm:text-sm">{item.product_name}</span>
                        <span className="mt-1 block text-[11px] leading-snug text-muted-foreground sm:text-xs">
                          Unit {item.unit_quantity} {item.unit}: {Number(item.unit_price).toLocaleString()} RWF
                        </span>
                        <span className="block text-[11px] leading-snug text-muted-foreground sm:hidden">
                          Item total: {(item.quantity * item.unit_price).toLocaleString()} RWF
                        </span>
                        <span className="mt-0.5 hidden text-xs text-muted-foreground sm:block">
                          Item total: {(item.quantity * item.unit_price).toLocaleString()} RWF
                        </span>
                      </span>
                    </span>
                    <span className="whitespace-nowrap rounded-md bg-muted/70 px-2 py-1 text-right text-xs font-medium text-foreground sm:min-w-24 sm:bg-transparent sm:px-0 sm:text-sm">
                      {(item.quantity * item.unit_quantity).toLocaleString()} {pluralizeUnit(item.unit, item.quantity * item.unit_quantity)}
                    </span>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t bg-muted/20 px-3 py-2.5 sm:px-4">
                {cartItemsPageCount > 1 ? (
                  <div className="flex items-center gap-2">
                    <Button type="button" size="sm" variant="outline" className="h-8" disabled={currentCartItemsPage <= 1} onClick={() => setCartItemsPage(p => Math.max(1, p - 1))} aria-label="Previous products">
                      <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <span className="text-xs text-muted-foreground">Products {((currentCartItemsPage - 1) * cartItemsPerPage) + 1}–{Math.min(currentCartItemsPage * cartItemsPerPage, cartItemCount)} of {cartItemCount}</span>
                    <Button type="button" size="sm" variant="outline" className="h-8" disabled={currentCartItemsPage >= cartItemsPageCount} onClick={() => setCartItemsPage(p => Math.min(cartItemsPageCount, p + 1))} aria-label="Next products">
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                ) : <span className="text-xs text-muted-foreground">{cartItemCount} {cartItemCount === 1 ? "product" : "products"}</span>}
                <span className="text-sm font-semibold text-foreground">Cart total: {total.toLocaleString()} RWF</span>
              </div>
            </section>
            <div className="flex items-center gap-2 rounded-2xl border border-dashed border-border bg-muted/30 px-3.5 py-3 text-xs text-muted-foreground">
              <Truck className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              Next, choose how you would like to receive your order.
            </div>
            </div>
            )}

            {checkoutStage === "method" && (
            <div className="space-y-4">
              <div className="flex items-start gap-3 rounded-2xl border border-border/70 bg-card p-3.5 shadow-soft">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent text-primary"><Truck className="h-5 w-5" aria-hidden="true" /></span>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-foreground">Delivery method</h3>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">Tell us who receives the order and whether it should be delivered or picked up from the market.</p>
                </div>
              </div>
              <div className="space-y-3">
              <h4 className="text-sm font-semibold text-foreground">How should we get this to you?</h4>
              <RadioGroup value={fulfillmentType} onValueChange={(v) => setFulfillmentType(v as FulfillmentType)} className="grid gap-2 sm:grid-cols-3">
                {[
                  { v: "deliver_self", title: "Deliver to me", desc: "I will receive the order at my address." },
                  { v: "deliver_other", title: "Deliver to someone else", desc: "Provide the recipient's details." },
                  { v: "self_pickup", title: "I'll pick up from the market", desc: "No delivery needed." },
                ].map((o) => (
                  (() => {
                    const Icon = o.v === "deliver_self" ? UserRound : o.v === "deliver_other" ? UserRoundPlus : Store;
                    const selected = fulfillmentType === o.v;
                    return <label key={o.v} htmlFor={`ff-${o.v}`} className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-3.5 transition-all duration-200 focus-within:ring-2 focus-within:ring-primary/40 ${selected ? "border-primary bg-primary/5 shadow-soft ring-1 ring-primary/20" : "border-border/80 hover:border-primary/40 hover:bg-accent/40"}`}>
                      <RadioGroupItem value={o.v} id={`ff-${o.v}`} className="mt-0.5" />
                      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${selected ? "text-primary" : "text-muted-foreground"}`} aria-hidden="true" />
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-foreground">{o.title}</span>
                        <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{o.desc}</span>
                      </span>
                    </label>;
                  })()
                ))}
              </RadioGroup>
              {fulfillmentType === "deliver_other" && (
                  <div className="grid gap-3 rounded-xl border bg-muted/20 p-3 pt-3 sm:grid-cols-2">
                    <div>
                      <Label className="text-xs">Recipient full name <span className="text-destructive">*</span></Label>
                      <Input value={recipientName} onChange={(e) => setRecipientName(e.target.value)} placeholder="e.g. Jane Uwase" className="mt-1 min-h-11" />
                    </div>
                  <div>
                    <Label className="text-xs">Recipient phone <span className="text-destructive">*</span></Label>
                    <Input value={recipientPhone} onChange={(e) => setRecipientPhone(e.target.value)} placeholder="+250 78..." className="mt-1 min-h-11" inputMode="tel" />
                  </div>
                </div>
              )}
              {fulfillmentType === "self_pickup" && (
                <div>
                  <Label className="text-xs">Notes (optional)</Label>
                  <Textarea value={pickupNote} onChange={(e) => setPickupNote(e.target.value)} rows={2} placeholder="Anything the vendor should know..." className="mt-1" />
                </div>
              )}
            </div>
            </div>
            )}

            {checkoutStage === "address" && fulfillmentType !== "self_pickup" && (
            <div className="space-y-4">
              <div className="flex items-start gap-3 rounded-2xl border border-border/70 bg-card p-3.5 shadow-soft">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent text-primary"><MapPin className="h-5 w-5" aria-hidden="true" /></span>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-foreground">Delivery address</h3>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">Tell us where the driver should bring your order. Delivery options come next.</p>
                </div>
              </div>
            <div className="space-y-4">
              <div className="space-y-2">
                <h4 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <MapPin className="h-4 w-4 text-primary" aria-hidden="true" /> Where should we deliver?
                </h4>
                <p className="text-xs text-muted-foreground">Choose where the driver should bring your order.</p>
              </div>
              <RadioGroup value={deliveryMode} className="grid gap-2 sm:grid-cols-3" onValueChange={(v: "saved" | "current" | "new") => {
                setDeliveryMode(v);
                if (v !== "saved") { setSelectedSavedAddress(""); }
                if (v === "saved" && selectedSavedAddress) {
                  const addr = savedAddresses.find(a => a.id === selectedSavedAddress);
                  if (addr) { setDeliveryAddress(addr.description ? `${addr.address} ${addr.description}` : addr.address); setDeliveryLat(addr.lat); setDeliveryLng(addr.lng); }
                } else {
                  setDeliveryAddress(""); setDeliveryLat(null); setDeliveryLng(null);
                }
              }}>
                {savedAddresses.length > 0 && (
                  <label htmlFor="loc-saved" className={`flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border px-3.5 py-2.5 text-sm shadow-sm transition-all duration-200 ${deliveryMode === "saved" ? "border-primary bg-primary/5 ring-1 ring-primary/20" : "border-border/80 hover:border-primary/40 hover:bg-accent/40"}`}>
                    <RadioGroupItem value="saved" id="loc-saved" /><Star className="h-4 w-4 text-primary" aria-hidden="true" /> Saved address
                  </label>
                )}
                <label htmlFor="loc-current" className={`flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border px-3.5 py-2.5 text-sm shadow-sm transition-all duration-200 ${deliveryMode === "current" ? "border-primary bg-primary/5 ring-1 ring-primary/20" : "border-border/80 hover:border-primary/40 hover:bg-accent/40"}`}>
                  <RadioGroupItem value="current" id="loc-current" /><Navigation className="h-4 w-4 text-primary" aria-hidden="true" /> Use my current location
                </label>
                <label htmlFor="loc-new" className={`flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border px-3.5 py-2.5 text-sm shadow-sm transition-all duration-200 ${deliveryMode === "new" ? "border-primary bg-primary/5 ring-1 ring-primary/20" : "border-border/80 hover:border-primary/40 hover:bg-accent/40"}`}>
                  <RadioGroupItem value="new" id="loc-new" /><MapPin className="h-4 w-4 text-primary" aria-hidden="true" /> Different delivery location
                </label>
              </RadioGroup>

              {deliveryMode === "saved" && savedAddresses.length > 0 && (
                <div className="space-y-2 max-h-[200px] overflow-y-auto">
                  {savedAddresses.map(addr => (
                    <button key={addr.id} type="button" onClick={() => {
                      setSelectedSavedAddress(addr.id);
                      setDeliveryAddress(addr.description ? `${addr.address} ${addr.description}` : addr.address);
                      setDeliveryLat(addr.lat); setDeliveryLng(addr.lng);
                    }} className={`w-full text-left rounded-lg border p-3 transition-all ${selectedSavedAddress === addr.id ? "border-primary bg-primary/5 ring-1 ring-primary/20" : "border-border/80 hover:border-primary/40 hover:bg-accent/40"}`}>
                      <div className="flex items-start gap-2">
                        <Star className={`h-4 w-4 mt-0.5 shrink-0 ${selectedSavedAddress === addr.id ? "text-primary fill-primary" : "text-muted-foreground"}`} />
                        <div>
                          <p className="text-sm font-medium text-foreground">{addr.label || "Saved Address"}</p>
                          <p className="text-xs text-muted-foreground">{addr.address}</p>
                          {addr.description && <p className="text-xs text-primary mt-0.5">{addr.description}</p>}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {(deliveryMode === "current" || deliveryMode === "new") && (
                <div className="space-y-3 rounded-xl border bg-card p-3 sm:p-4">
                  {deliveryMode === "new" && (
                    <div>
                      <Label className="text-xs">Address label (e.g. "Home", "Office")</Label>
                      <Input value={newAddressLabel} onChange={e => setNewAddressLabel(e.target.value)} placeholder="Home" className="mt-1" />
                    </div>
                  )}
                  <Button type="button" variant="outline" size="sm" onClick={getCurrentLocation} disabled={gettingLocation} className="min-h-11 w-full justify-center">
                    {gettingLocation ? <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent mr-2" /> : <Navigation className="h-4 w-4 mr-2" />}
                    {deliveryLat != null && locationSource === "gps" ? "Refresh my shared location" : "Share my location"}
                  </Button>
                  <AddressSearch onResolved={(p) => applyPlace(p, "google_search")} />
                  {deliveryAddress && (
                    <div className="rounded-lg border bg-primary/5 p-2.5 text-xs text-foreground">
                      <Navigation className="inline h-3 w-3 mr-1 text-primary" />{deliveryAddress}
                      {deliveryLat != null && deliveryLng != null && (
                        <a href={googleMapsLink(deliveryLat, deliveryLng)!} target="_blank" rel="noreferrer" className="ml-2 font-medium text-primary underline">View on map</a>
                      )}
                    </div>
                  )}
                  {locationSource === "gps" && deliveryLat != null && deliveryLng != null && import.meta.env["VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_BROWSER_KEY"] && (
                    <div className="overflow-hidden rounded-lg border">
                      <img
                        alt="Your detected location on the map"
                        className="h-40 w-full object-cover"
                        src={`https://maps.googleapis.com/maps/api/staticmap?center=${deliveryLat},${deliveryLng}&zoom=17&size=600x240&scale=2&markers=color:red%7C${deliveryLat},${deliveryLng}&key=${import.meta.env["VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_BROWSER_KEY"]}`}
                      />
                      <p className="px-2.5 py-1.5 text-[11px] text-muted-foreground">
                        Exact GPS: {deliveryLat.toFixed(6)}, {deliveryLng.toFixed(6)}{gpsAccuracy != null ? ` · ±${Math.round(gpsAccuracy)} m` : ""}
                      </p>
                    </div>
                  )}
                  {locationError && (
                    <p className="text-xs text-destructive flex items-start gap-1.5">
                      <AlertCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                      {locationError} search your address above instead.
                    </p>
                  )}
                  {addressFields}
                  {deliveryMode === "new" && (
                    <div className="flex items-center gap-2">
                      <input type="checkbox" id="save-addr" checked={saveNewAddress} onChange={e => setSaveNewAddress(e.target.checked)} className="rounded" />
                      <Label htmlFor="save-addr" className="text-xs text-muted-foreground">Save this address for future orders</Label>
                    </div>
                  )}
                </div>
              )}
            </div>
            </div>
            )}

            {checkoutStage === "delivery" && fulfillmentType !== "self_pickup" && (
            <div className="space-y-4">
              <div className="flex items-start gap-3 rounded-2xl border border-border/70 bg-card p-3.5 shadow-soft">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent text-primary"><Package className="h-5 w-5" aria-hidden="true" /></span>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-foreground">Delivery choices</h3>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">Pick how your order travels from {marketName || "the market"} to your door.</p>
                </div>
              </div>
              <div className="flex items-start justify-between gap-3 rounded-2xl border border-border/70 bg-muted/30 p-3.5">
                <div className="flex min-w-0 items-start gap-2.5">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">Delivering to</p>
                    <p className="mt-0.5 text-sm font-semibold leading-snug text-foreground [overflow-wrap:anywhere]">{finalDeliveryAddress || deliveryAddress || structuredAddress || "Your selected location"}</p>
                  </div>
                </div>
                <Button type="button" variant="ghost" size="sm" className="h-7 shrink-0 rounded-full px-3 text-xs text-primary hover:bg-accent" onClick={() => setCheckoutStage("address")}>Edit</Button>
              </div>
              {selectedTransportOption?.delivery_mode === "negotiable" && (
                <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-sm text-amber-900">
                  <div className="flex items-start gap-2.5">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                    <div>
                      <p className="font-semibold">Transport is paid on delivery</p>
                      <p className="mt-0.5 text-xs leading-relaxed">The driver agrees the transport price with you on arrival. Delivery choices below show the available modes for your order.</p>
                    </div>
                  </div>
                </div>
              )}
              {String(fulfillmentType) !== "self_pickup" && (
                deliveryLat != null && (calculatingDistance || transportOptionsLoading || updatingTransportGroup) ? (
                  <div className="relative overflow-hidden rounded-2xl border border-primary/20 bg-gradient-to-br from-accent via-background to-primary/5 p-4 shadow-soft" role="status" aria-live="polite">
                    <div className="flex items-start gap-3">
                      <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-soft">
                        <span className="absolute inset-0 animate-ping rounded-2xl bg-primary/25" aria-hidden="true" />
                        <Truck className="relative h-5 w-5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold text-foreground">Finding the best delivery options…</p>
                        <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                          {calculatingDistance
                            ? "Measuring the distance from the market to your drop-off point."
                            : updatingTransportGroup
                              ? "Recalculating fees for your selected transport."
                              : "Checking available transport modes and prices for your order."}
                        </p>
                      </div>
                    </div>
                    <div className="mt-3.5 h-1.5 overflow-hidden rounded-full bg-primary/15">
                      <div className="h-full w-1/2 animate-checkout-progress rounded-full bg-primary" />
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2" aria-hidden="true">
                      {[0, 1].map((i) => (
                        <div key={i} className="flex items-center gap-2 rounded-xl border border-border/60 bg-card/80 p-2.5">
                          <div className="h-10 w-10 shrink-0 animate-pulse rounded-lg bg-muted" style={{ animationDelay: `${i * 150}ms` }} />
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="h-2.5 w-3/4 animate-pulse rounded-full bg-muted" style={{ animationDelay: `${i * 150}ms` }} />
                            <div className="h-2 w-1/2 animate-pulse rounded-full bg-muted" style={{ animationDelay: `${i * 150 + 80}ms` }} />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                <div className={`rounded-2xl border p-3.5 text-sm shadow-soft ${distanceError ? "border-destructive/40 bg-destructive/5" : "border-border/70 bg-card"}`}>
                  {distanceError ? (
                    <div className="space-y-1.5">
                      <p className="text-destructive text-xs flex items-start gap-1.5"><AlertCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" />{distanceError}</p>
                      {deliveryLat != null && deliveryLng != null && (
                        <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={() => calculateRoute(deliveryLat, deliveryLng)}>Retry</Button>
                      )}
                    </div>
                  ) : quoteId ? (
                    <div className="space-y-0.5">
                      <div className="flex justify-between"><span className="text-muted-foreground">Distance</span><span className="font-medium text-foreground">{distanceKm} km{durationMin ? ` · ~${durationMin} min` : ""}</span></div>
                      <div className="space-y-2 py-3">
                        <p className="text-sm font-semibold">Available delivery choices</p>
                        {(() => {
                          const mainGroup = selectedTransportOption?.additional_transports?.find(group => group.group_key === "main");
                          return <section className="space-y-3 rounded-xl border bg-background p-3 sm:p-4" aria-label="Main load and delivery mode">
                            <div className="space-y-2">
                              <h5 className="font-semibold text-foreground">{mainGroup ? "Main load" : "Choose delivery mode"}</h5>
                              {mainGroup && <ul className="grid gap-1 rounded-lg bg-muted/40 p-3 sm:grid-cols-2">
                                {mainGroup.items.map(item => {
                                  const cartItem = cart?.items.find(entry => entry.variation_id === item.variation_id);
                                  return <li key={item.variation_id} className="list-inside list-disc text-xs">
                                    <span className="font-medium text-foreground">{cartItem?.product_name || "Product"}</span>
                                    <span className="text-muted-foreground"> · {((cartItem?.unit_quantity || 1) * item.quantity).toLocaleString()} {pluralizeUnit(cartItem?.unit || "unit", (cartItem?.unit_quantity || 1) * item.quantity)}</span>
                                  </li>;
                                })}
                              </ul>}
                              {mainGroup && <p className="text-xs text-muted-foreground">Choose one transport mode for all products in this load.</p>}
                            </div>
                            <RadioGroup value={selectedTransportModeId} onValueChange={value => void chooseMainTransport(value)} className="grid gap-2 sm:grid-cols-2">
                          {transportOptions.filter(option => option.available).map(option => <label key={option.mode_id} className={`flex items-start gap-3 rounded-xl border p-3 transition-colors ${selectedTransportModeId === option.mode_id ? "border-primary bg-primary/5 shadow-sm" : "border-border"}`}>
                            <RadioGroupItem value={option.mode_id || ""} disabled={!!updatingTransportGroup} className="mt-1" />
                            {option.image_url ? <img src={option.image_url} alt="" className="h-[72px] w-[88px] shrink-0 rounded-xl border object-cover" /> : <span className="flex h-[72px] w-[88px] shrink-0 items-center justify-center rounded-xl border bg-muted text-muted-foreground"><Truck className="h-6 w-6" aria-hidden="true" /></span>}
                            <span className="min-w-0 flex-1">
                              <span className="block font-semibold text-foreground">{option.mode_name}</span>
                                <span className="mt-1 block font-semibold text-foreground">{option.delivery_mode === "negotiable" ? "Fee to be agreed on delivery" : `${Number(option.main_transport_fee ?? option.transport_fee ?? 0).toLocaleString()} RWF`}</span>
                            </span>
                          </label>)}
                            </RadioGroup>
                          </section>;
                        })()}
                        {additionalPlanGroups.length > 0 && <section className="space-y-3 rounded-xl border border-amber-300 bg-amber-50/50 p-3 sm:p-4" aria-labelledby="product-specific-transport-title">
                          <div>
                            <h5 id="product-specific-transport-title" className="font-semibold text-foreground">Choose transport for these products</h5>
                            <p className="mt-0.5 text-xs text-muted-foreground">Each group below needs its own transport choice. Prices use that model's market settings and update the delivery total after selection.</p>
                          </div>
                          {additionalPlanGroups.map((group, groupIndex) => <fieldset key={group.group_key} className="space-y-3 rounded-xl border bg-background p-3 sm:p-4">
                            <legend className="px-1 text-sm font-semibold">Separate load {groupIndex + 1}</legend>
                            <div className="space-y-2">
                              {group.items.map(item => {
                              const cartItem = cart?.items.find(entry => entry.variation_id === item.variation_id);
                              return <div key={item.variation_id} className="flex items-center justify-between gap-3 rounded-lg bg-muted/40 px-3 py-2 text-sm"><span className="min-w-0 font-medium">{cartItem?.product_name || "Product"}<span className="ml-1 font-normal text-muted-foreground">· {((cartItem?.unit_quantity || 1) * item.quantity).toLocaleString()} {pluralizeUnit(cartItem?.unit || "unit", (cartItem?.unit_quantity || 1) * item.quantity)}</span></span><span className="shrink-0 text-xs text-muted-foreground">Separate delivery</span></div>;
                            })}
                            </div>
                            <p className="text-xs text-muted-foreground">{group.reason}</p>
                            {group.selection_required && <p className="rounded-md bg-amber-100 px-3 py-2 text-xs font-medium text-amber-900">Choose a transport model to calculate this group's delivery fee.</p>}
                            <RadioGroup value={group.selection_required ? "" : group.mode_id} onValueChange={modeId => void chooseProductTransport(group.group_key, modeId)} className="grid gap-2 sm:grid-cols-2">
                              {(group.model_options || []).filter(model => model.available).map(model => <label key={model.mode_id} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors ${!group.selection_required && group.mode_id === model.mode_id ? "border-primary bg-primary/5 ring-1 ring-primary/20" : "border-border hover:border-primary/40"}`}>
                                <RadioGroupItem value={model.mode_id} disabled={!!updatingTransportGroup} className="mt-1" />
                                {model.image_url ? <img src={model.image_url} alt="" className="h-12 w-14 shrink-0 rounded-md border object-cover" /> : <span className="flex h-12 w-14 shrink-0 items-center justify-center rounded-md border bg-muted text-muted-foreground"><Truck className="h-5 w-5" aria-hidden="true" /></span>}
                                <span className="min-w-0 flex-1 text-xs">
                                  <span className="block font-semibold text-foreground">{model.mode_name}</span>
                                  <span className="mt-1 block font-semibold text-foreground">{model.delivery_mode === "negotiable" ? "Fee to be agreed on delivery" : `${Number(model.transport_fee || 0).toLocaleString()} RWF for this group`}</span>
                                  {(model.max_weight_kg != null || model.max_volume_liters != null) && <span className="mt-0.5 block text-muted-foreground">Capacity: {[model.max_weight_kg != null ? `${model.max_weight_kg} kg` : null, model.max_volume_liters != null ? `${model.max_volume_liters} L` : null].filter(Boolean).join(" / ")}</span>}
                                  {!model.available && model.message && <span className="mt-0.5 block text-destructive">{model.message}</span>}
                                </span>
                              </label>)}
                            </RadioGroup>
                            {!(group.model_options || []).some(model => model.available) && <p role="alert" className="text-xs text-destructive">No configured transport model can carry this product group under the current limits.</p>}
                          </fieldset>)}
                          {updatingTransportGroup && <p role="status" className="text-xs text-muted-foreground">Recalculating transport fees...</p>}
                        </section>}
                        {transportOptions.length > 0 && !transportOptions.some(option => option.available) && <p role="alert" className="text-sm text-destructive">No active transport mode can serve this cart with its current delivery distance and item limits.</p>}
                        {!transportOptions.length && (transportOptionsLoading
                          ? <p role="status" className="flex items-center gap-2 py-3 text-sm text-muted-foreground"><span className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />Loading delivery choices...</p>
                          : <p role="alert" className="text-sm text-destructive">{transportOptionsError || "No transport option has an active global or market price."}</p>)}
                      </div>
                      {selectedTransportOption?.delivery_mode === "calculated" && <div className="space-y-2 rounded-xl border bg-muted/20 p-3 text-sm sm:p-4">
                        <p className="font-semibold text-foreground">Delivery cost breakdown</p>
                        {selectedTransportOption.additional_transports?.filter(group => group.group_key !== "main").map((group, groupIndex) => <div key={group.group_key} className="rounded-lg border bg-background p-3 text-xs">
                          <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 font-semibold"><span>Separate load {groupIndex + 1}: {group.selection_required ? "Choose a model" : group.mode_name || "Selected model"}</span><span>{group.selection_required ? "Pending choice" : group.delivery_mode === "negotiable" ? "Fee to be agreed" : `${Number(group.transport_fee || 0).toLocaleString()} RWF`}</span></div>
                          <p className="mt-1 text-muted-foreground">{group.reason}</p>
                          <ul className="mt-1 list-disc pl-4 text-foreground">{group.items.map(item => { const cartItem = cart?.items.find(entry => entry.variation_id === item.variation_id); return <li key={item.variation_id}>{cartItem?.product_name || "Product"} — {item.quantity}</li>; })}</ul>
                        </div>)}
                        {Number(selectedTransportOption.weight_cost || 0) > 0 && <div className="flex justify-between"><span>Weight ({Number(selectedTransportOption.weight_kg || 0)} kg)</span><span>{Number(selectedTransportOption.weight_cost).toLocaleString()} RWF</span></div>}
                        {Number(selectedTransportOption.volume_cost || 0) > 0 && <div className="flex justify-between"><span>Volume ({Number(selectedTransportOption.volume_liters || 0)} L)</span><span>{Number(selectedTransportOption.volume_cost).toLocaleString()} RWF</span></div>}
                        {Number(selectedTransportOption.legacy_quantity_cost || 0) > 0 && <div className="flex justify-between"><span>Quantity surcharge</span><span>{Number(selectedTransportOption.legacy_quantity_cost).toLocaleString()} RWF</span></div>}
                        {selectedTransportOption.unit_quantities && <div className="border-t pt-1"><div className="text-xs font-medium">Cart quantities by unit</div>{Object.entries(selectedTransportOption.unit_quantities).map(([unit, quantity]) => <div key={unit} className="flex justify-between text-xs text-muted-foreground"><span>{unit}</span><span>{Number(quantity).toLocaleString()}</span></div>)}</div>}
                        {Number(selectedTransportOption.quantity_range_fee || 0) > 0 && <div className="flex justify-between"><span>Unit range fee ({selectedTransportOption.quantity_strategy?.replace(/_/g, " ")})</span><span>{Number(selectedTransportOption.quantity_range_fee).toLocaleString()} RWF</span></div>}
                        {Number(selectedTransportOption.handling_fee || 0) > 0 && <div className="flex justify-between"><span>Handling</span><span>{Number(selectedTransportOption.handling_fee).toLocaleString()} RWF</span></div>}
                        {Number(selectedTransportOption.per_trip_fee || 0) > 0 && <div className="flex justify-between"><span>Trips ({selectedTransportOption.trip_count || 1})</span><span>{Number(selectedTransportOption.per_trip_fee).toLocaleString()} RWF</span></div>}
                        <div className="flex justify-between text-muted-foreground"><span>Required trips</span><span>{selectedTransportOption.trip_count || 1}</span></div>
                        {additionalPlanGroups.length > 0 && <label className="flex min-h-11 items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs leading-relaxed text-amber-950"><input className="mt-0.5 h-4 w-4 shrink-0 accent-primary" type="checkbox" checked={transportPlanAcknowledged} onChange={event => setTransportPlanAcknowledged(event.target.checked)} /><span>I reviewed and accept the additional transport, product allocation, and charges shown above.</span></label>}
                      </div>}
                      {negotiableDelivery && additionalPlanGroups.length > 0 && <div className="space-y-2 border-t py-2 text-xs">
                        {additionalPlanGroups.map(group => <div key={group.group_key} className="rounded-md border p-2"><p className="font-medium">Additional transport: {group.mode_name || "Configured mode"}</p><p className="text-muted-foreground">{group.reason}</p><p>{group.items.map(item => { const cartItem = cart?.items.find(entry => entry.variation_id === item.variation_id); return `${cartItem?.product_name || "Product"} — ${item.quantity}`; }).join(", ")}</p></div>)}
                        <label className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-2 text-amber-950"><input className="mt-0.5" type="checkbox" checked={transportPlanAcknowledged} onChange={event => setTransportPlanAcknowledged(event.target.checked)} /><span>I reviewed and accept the additional transport and product allocation shown above.</span></label>
                      </div>}
                      <div className="flex justify-between"><span className="text-muted-foreground">{productTransportSelectionPending || additionalPlanGroups.length > 0 ? "Estimated delivery fee (main + separate loads)" : "Delivery fee"}</span><span className="font-medium text-foreground">{negotiableDelivery ? "To be agreed on delivery" : `${transportFee.toLocaleString()} RWF`}</span></div>
                      {activeExtraFees.map(f => (
                        <div key={f.id} className="flex justify-between"><span className="text-muted-foreground">{f.name}</span><span className="font-medium text-foreground">{f.amount.toLocaleString()} RWF</span></div>
                      ))}
                      <div className="flex justify-between border-t pt-1 mt-1 font-semibold"><span>{productTransportSelectionPending ? "Estimated total" : negotiableDelivery ? "Provisional amount due now" : "Total"}</span><span className="text-primary">{grandTotal.toLocaleString()} RWF</span></div>
                      {productTransportSelectionPending && <p className="text-xs font-medium text-amber-800">Choose a model for every separate load to calculate your confirmed delivery fee and total.</p>}
                      {negotiableDelivery && <p className="text-xs text-amber-700">The final amount including delivery is not confirmed yet.</p>}
                    </div>
                  ) : (
                    <div className="flex items-start gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent text-primary"><MapPin className="h-5 w-5" aria-hidden="true" /></span>
                      <div>
                        <p className="text-sm font-semibold text-foreground">Choose a location to see delivery options</p>
                        <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">Use your current location or search an address above, and we&apos;ll calculate distance and available transport choices.</p>
                      </div>
                    </div>
                  )}
                </div>
                )
              )}
            </div>
            )}

            {checkoutStage === "payment" && (
            <div className="space-y-4">
              <div className="flex items-start gap-3 rounded-2xl border border-border/70 bg-card p-3.5 shadow-soft">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent text-primary"><CreditCard className="h-5 w-5" aria-hidden="true" /></span>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-foreground">Payment</h3>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">Review your final total, send payment to the number below, then enter the transaction details.</p>
                </div>
              </div>
            {/* Order Summary (compact, collapsible) */}
            <div className="rounded-2xl border border-border/70 bg-card p-4 shadow-soft sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h4 className="truncate font-semibold text-foreground">Order from: {marketName || "Market"}</h4>
                  <p className="mt-1 text-xs text-muted-foreground">Order summary</p>
                </div>
                <span className="shrink-0 rounded-full bg-accent px-2.5 py-1 text-[10px] font-bold text-primary">{cartItemCount} {cartItemCount === 1 ? "item" : "items"}</span>
              </div>
              <details className="group mt-3">
                <summary className="flex cursor-pointer list-none items-center justify-between rounded-xl border border-border/70 bg-muted/30 px-3 py-2.5 text-xs font-semibold text-foreground transition-colors hover:bg-muted/60">
                  View item breakdown
                  <ChevronRight className="h-4 w-4 text-muted-foreground transition-transform duration-200 group-open:rotate-90" aria-hidden="true" />
                </summary>
                <div className="mt-2 max-h-60 space-y-0 overflow-y-auto rounded-xl border border-border/60 bg-background px-3">
                  {cart?.items.map(item => (
                    <div key={item.id} className="flex items-start justify-between gap-3 border-b py-2.5 text-sm last:border-b-0">
                      <span className="min-w-0 text-foreground [overflow-wrap:anywhere]">{item.product_name}{" "}<span className="text-xs text-muted-foreground">· {item.quantity} × {item.unit_quantity > 1 ? `${item.unit_quantity} ` : ""}{pluralizeUnit(item.unit, item.quantity * item.unit_quantity)}</span><span className="mt-1 block text-xs text-muted-foreground">Unit price: {item.unit_price.toLocaleString()} RWF / {item.unit_quantity > 1 ? `${item.unit_quantity} ` : ""}{item.unit}</span></span>
                      <span className="shrink-0 text-right font-medium text-foreground"><span className="block text-[10px] font-normal text-muted-foreground">Line total</span>{(item.unit_price * item.quantity).toLocaleString()} RWF</span>
                    </div>
                  ))}
                </div>
              </details>
              <div className="mt-3 space-y-1 border-t pt-3 text-sm">
                <div className="flex justify-between text-muted-foreground"><span>Merchandise subtotal</span><span>{total.toLocaleString()} RWF</span></div>
                {showCommissionToBuyer && buyerCommission > 0 && (
                  <div className="flex justify-between text-muted-foreground">
                    <span>Service Fee{commissionResult.commissionMode === "shared" ? " (your share)" : ""}</span>
                    <span>{buyerCommission.toLocaleString()} RWF</span>
                  </div>
                )}
                {fulfillmentType !== "self_pickup" && selectedTransportOption?.delivery_mode === "calculated" && <div className="flex justify-between text-muted-foreground"><span>{selectedTransportOption.mode_name} ({calculatingDistance ? "..." : distanceKm > 0 ? `${distanceKm}km` : "—"})</span><span>{transportFee.toLocaleString()} RWF</span></div>}
                {fulfillmentType !== "self_pickup" && negotiableDelivery && <div className="flex justify-between text-amber-600"><span>{selectedTransportOption?.mode_name}</span><span className="text-xs">Fee to be agreed on delivery</span></div>}
                {activeExtraFees.map(f => (
                  <div key={f.id} className="flex justify-between text-muted-foreground"><span>{f.name}</span><span>{f.amount.toLocaleString()} RWF</span></div>
                ))}
                <div className="flex justify-between gap-3 border-t pt-3 font-bold text-foreground"><span>{negotiableDelivery ? "Provisional amount due now" : "Total to Pay"}</span><span className="shrink-0 text-primary">{grandTotal.toLocaleString()} RWF</span></div>
                {negotiableDelivery && <p className="text-xs text-amber-700">The delivery fee is not included. Your final total will be confirmed after agreement.</p>}
              </div>
            </div>

            {/* Delivery recap */}
            <div className="space-y-2 rounded-2xl border border-border/70 bg-card p-4 text-sm shadow-soft">
              <div className="flex items-center justify-between gap-2">
                <h4 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <MapPin className="h-4 w-4 text-primary" aria-hidden="true" /> Delivery details
                </h4>
                <Button variant="ghost" size="sm" className="h-7 rounded-full px-3 text-xs text-primary hover:bg-accent" onClick={() => setCheckoutStage(fulfillmentType === "self_pickup" ? "method" : "delivery")}>Edit</Button>
              </div>
              <p className="text-xs text-muted-foreground">
                {fulfillmentType === "deliver_self" ? "Deliver to me"
                  : fulfillmentType === "deliver_other" ? `Deliver to ${recipientName || "someone else"} (${recipientPhone})`
                  : "Self pickup from the market"}
              </p>
              {finalDeliveryAddress && <p className="text-xs text-foreground">{finalDeliveryAddress}</p>}
              {fulfillmentType !== "self_pickup" && selectedTransportOption && (
                <p className="flex items-center justify-between gap-2 rounded-lg bg-muted/40 px-2.5 py-1.5 text-xs text-foreground">
                  <span className="font-medium">{selectedTransportOption.mode_name || "Delivery option"}</span>
                  <span className="text-muted-foreground">
                    {selectedTransportOption.delivery_mode === "negotiable" ? "Fee to be agreed" : `${transportFee.toLocaleString()} RWF`}
                  </span>
                </p>
              )}
              {deliveryDescription.trim() && <p className="text-xs text-muted-foreground italic">{deliveryDescription.trim()}</p>}
              {additionalDeliveryInstructions.trim() && <p className="text-xs text-muted-foreground"><span className="font-medium text-foreground">Additional instructions: </span>{additionalDeliveryInstructions.trim()}</p>}
            </div>

            {/* Payment */}
            <div className="space-y-2.5 overflow-hidden rounded-2xl border border-primary/25 bg-gradient-to-br from-primary/10 via-accent/60 to-background p-4 text-center shadow-soft sm:p-5">
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-soft">
                <Smartphone className="h-5 w-5" aria-hidden="true" />
              </div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-primary/80">
                {paymentTarget.direct ? "Pay seller directly" : "Mobile Money payment"}
              </p>
              <p className="text-sm text-muted-foreground">
                {paymentTarget.direct ? "Send payment directly to the seller:" : "Send payment to Mobile Money:"}
              </p>
              {paymentTarget.number ? (
                <>
                  <p className="text-2xl font-extrabold tracking-wider text-foreground">{paymentTarget.number}</p>
                  <p className="text-sm font-medium text-foreground">{paymentTarget.name}</p>
                </>
              ) : (
                <p className="text-sm font-medium text-amber-700">
                  No payment number configured yet please contact support before paying.
                </p>
              )}
              <div className="pt-1">
                <span className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-1.5 text-base font-extrabold text-primary-foreground shadow-soft">
                  {grandTotal.toLocaleString()} RWF{negotiableDelivery ? " (provisional)" : ""}
                </span>
                {negotiableDelivery && <span className="mt-1 block text-[11px] text-amber-700">Delivery fee excluded, confirmed later.</span>}
              </div>
              {paymentSettings.instructions && (
                <p className="whitespace-pre-line rounded-xl bg-background/70 p-3 text-xs text-muted-foreground">{paymentSettings.instructions}</p>
              )}
              {paymentTarget.direct && (
                <p className="text-[11px] font-medium text-emerald-700">This seller collects payments on their own number.</p>
              )}
            </div>
            <div className="space-y-3 rounded-2xl border border-border/70 bg-card p-4 shadow-soft">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-primary"><CreditCard className="h-4 w-4" aria-hidden="true" /></span>
                <div>
                  <p className="text-sm font-bold text-foreground">Confirm your payment</p>
                  <p className="text-[11px] text-muted-foreground">Enter the transaction reference and exact amount you sent.</p>
                </div>
              </div>
              <div>
                <Label className="text-sm font-medium text-foreground">Payment Transaction ID</Label>
                <Input value={paymentTxId} onChange={e => setPaymentTxId(e.target.value)} placeholder="Enter MoMo transaction ID..." className="mt-1 min-h-11" />
              </div>
              <div>
                <Label className="text-sm font-medium text-foreground">{negotiableDelivery ? "Amount Paid Now (RWF)" : "Amount Paid (RWF)"}</Label>
                <Input value={paymentAmount} onChange={e => setPaymentAmount(e.target.value)} type="number" placeholder="Amount..." className="mt-1 min-h-11" />
              </div>
            </div>
            </div>
            )}
          </motion.div>
          </AnimatePresence>
          </div>
          <DialogFooter className="sticky bottom-0 z-10 grid shrink-0 grid-cols-2 gap-2 border-t border-border/70 bg-background/95 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur sm:flex sm:items-center sm:justify-between sm:px-6 sm:py-4">
            <div className="col-span-2 flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-gradient-to-r from-accent via-background to-background px-3 py-2 sm:mr-auto sm:min-w-[200px]">
              <div>
                <span className="block text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                  {negotiableDelivery ? "Provisional amount due now" : fulfillmentType === "self_pickup" || selectedTransportOption ? "Order total" : "Subtotal so far"}
                </span>
                <span className="text-base font-extrabold text-foreground">{grandTotal.toLocaleString()} RWF</span>
              </div>
              <span className="hidden items-center gap-1 text-[10px] font-semibold text-primary sm:flex">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Secure checkout
              </span>
            </div>
            {((checkoutStage === "method" && methodValidationError) ||
              (checkoutStage === "address" && addressValidationError) ||
              (checkoutStage === "delivery" && deliveryValidationError)) ? (
              <p role="status" className="col-span-2 rounded-lg bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-900">
                To continue:{" "}
                {checkoutStage === "method"
                  ? methodValidationError
                  : checkoutStage === "address"
                    ? addressValidationError
                    : deliveryValidationError}
              </p>
            ) : null}
            <Button
              variant="outline"
              className="min-h-11 rounded-xl px-2 text-xs sm:px-4 sm:text-sm"
              onClick={checkoutStage === "order" ? () => setCheckoutOpen(false) : goBackStage}
            >
              {checkoutStage === "order" ? "Back to cart" : "Back"}
            </Button>
            {checkoutStage === "payment" ? (
              <Button
                className="min-h-11 rounded-xl px-2 text-xs sm:px-4 sm:text-sm"
                onClick={handleConfirmPayment}
                disabled={submitting || calculatingDistance || !paymentTxId.trim()}
              >
                {submitting ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" aria-hidden="true" />}
                {submitting ? "Placing order..." : "Confirm Payment"}
              </Button>
            ) : (
              <Button
                className="min-h-11 rounded-xl px-2 text-xs sm:px-4 sm:text-sm"
                onClick={advanceCheckout}
                disabled={
                  checkoutStage === "method" ? !!methodValidationError
                    : checkoutStage === "address" ? !!addressValidationError
                    : checkoutStage === "delivery" ? !!deliveryValidationError
                    : false
                }
              >
                {checkoutStage === "delivery" && (calculatingDistance || transportOptionsLoading || updatingTransportGroup) ? (
                  <><LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> Loading options...</>
                ) : (
                  <>
                    {checkoutStage === "order"
                      ? "Delivery method"
                      : checkoutStage === "method"
                        ? (fulfillmentType === "self_pickup" ? "Review & pay" : "Delivery address")
                        : checkoutStage === "address"
                          ? "Delivery choices"
                          : "Continue to payment"}
                    <ChevronRight className="ml-1 h-4 w-4" aria-hidden="true" />
                  </>
                )}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Success screen after payment */}
      <Dialog open={successOpen} onOpenChange={setSuccessOpen}>
        <DialogContent className="max-h-[92dvh] w-[calc(100vw-1.5rem)] max-w-sm overflow-y-auto rounded-3xl border-primary/20 p-0 text-center">
          <DialogTitle className="sr-only">Order placed successfully</DialogTitle>
          <DialogDescription className="sr-only">Your order was placed and is awaiting payment confirmation.</DialogDescription>
          <div className="relative overflow-hidden bg-gradient-to-br from-accent via-background to-brand-citrus/20 px-5 pb-4 pt-5">
            <div className="pointer-events-none absolute -left-10 -top-12 h-32 w-32 rounded-full bg-primary/10 blur-2xl" aria-hidden="true" />
            <div className="pointer-events-none absolute -right-8 top-4 h-24 w-24 rounded-full bg-brand-citrus/20 blur-2xl" aria-hidden="true" />
            <motion.div
              initial={{ scale: 0.5, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: "spring", stiffness: 260, damping: 18 }}
              className="relative mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lift"
            >
              <motion.span
                className="absolute inset-0 rounded-full bg-primary/25"
                animate={{ scale: [1, 1.55], opacity: [0.45, 0] }}
                transition={{ duration: 1.7, repeat: Infinity, ease: "easeOut" }}
                aria-hidden="true"
              />
              <CheckCircle2 className="relative h-8 w-8" aria-hidden="true" />
            </motion.div>
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.12, duration: 0.35 }}
            >
              <h3 className="mt-3 text-xl font-extrabold tracking-tight text-foreground">Order placed!</h3>
              <p className="mt-1 text-pretty text-[13px] leading-snug text-muted-foreground">
                Payment submitted successfully. We&apos;re verifying it now — you&apos;ll be notified as soon as it&apos;s confirmed.
              </p>
              {lastOrderShort && (
                <span className="mt-2 inline-flex items-center rounded-full border border-primary/15 bg-card px-3 py-1 text-[11px] font-bold text-primary shadow-soft">
                  Order #{lastOrderShort}
                </span>
              )}
            </motion.div>
          </div>
          <div className="space-y-2.5 px-4 pb-4 pt-3">
            {successEta && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.22, duration: 0.3 }}
                className="flex items-center gap-3 rounded-2xl border border-primary/25 bg-gradient-to-r from-primary/10 via-accent to-background p-3 text-left shadow-soft"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-soft">
                  {successEta.pickup ? <Store className="h-5 w-5" aria-hidden="true" /> : <Clock className="h-5 w-5" aria-hidden="true" />}
                </span>
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-primary/80">
                    {successEta.pickup ? "Pickup" : "Estimated delivery"}
                  </p>
                  {successEta.pickup ? (
                    <>
                      <p className="text-sm font-extrabold leading-tight text-foreground">Pickup at {successEta.market || "the market"}</p>
                      <p className="text-[11px] text-muted-foreground">We&apos;ll notify you when your order is ready.</p>
                    </>
                  ) : successEta.minutes ? (
                    <>
                      <p className="text-base font-extrabold leading-tight text-foreground">
                        ~{successEta.minutes} min <span className="text-xs font-semibold text-muted-foreground">drive from the market</span>
                      </p>
                      <p className="text-[11px] leading-snug text-muted-foreground">Estimated travel time after payment confirmation, plus packing.</p>
                    </>
                  ) : (
                    <>
                      <p className="text-sm font-extrabold leading-tight text-foreground">Delivery ETA will be confirmed</p>
                      <p className="text-[11px] text-muted-foreground">We&apos;ll share the delivery time once payment is verified.</p>
                    </>
                  )}
                </div>
              </motion.div>
            )}
            <div className="space-y-2 text-left">
              <div className="flex items-center gap-2.5 rounded-xl border border-border/70 bg-card px-3 py-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent text-primary"><CreditCard className="h-4 w-4" aria-hidden="true" /></span>
                <div>
                  <p className="text-xs font-bold text-foreground">Payment verification</p>
                  <p className="text-[11px] text-muted-foreground">Our team confirms your Mobile Money payment.</p>
                </div>
              </div>
              <div className="flex items-center gap-2.5 rounded-xl border border-border/70 bg-card px-3 py-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent text-primary"><Truck className="h-4 w-4" aria-hidden="true" /></span>
                <div>
                  <p className="text-xs font-bold text-foreground">Order updates</p>
                  <p className="text-[11px] text-muted-foreground">Track your order as it&apos;s packed and delivered.</p>
                </div>
              </div>
            </div>
            {shopStatus.settings?.delivery_time_message && (
              <div className="rounded-xl border border-primary/20 bg-primary/5 p-2.5 text-[11px] font-medium text-primary">
                {shopStatus.settings.delivery_time_message}
              </div>
            )}
            <Button
              className="h-10 w-full rounded-xl text-sm font-bold"
              onClick={() => { setSuccessOpen(false); navigate("/my-orders"); }}
            >
              View my orders
            </Button>
            <Button
              variant="ghost"
              className="h-8 w-full rounded-full text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
              onClick={() => { setSuccessOpen(false); navigate("/products"); }}
            >
              Continue shopping
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default CartDrawer;
