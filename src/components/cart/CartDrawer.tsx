import { useState, useEffect } from "react";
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

import { Minus, Plus, Trash2, ShoppingBag, CreditCard, CheckCircle2, Smartphone, MapPin, Navigation, BookmarkPlus, Star, AlertCircle, MessageSquarePlus } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { motion, AnimatePresence } from "framer-motion";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { useCommissionCalculator, commissionModeLabels, scopeLabels, getCalculationMethodLabel } from "@/hooks/useCommissionCalculator";
import { notifyEvent, shortOrderId } from "@/lib/notify";
import { useShopStatus } from "@/hooks/useShopStatus";
import CartNoteDisplay from "@/components/orders/CartNoteDisplay";
import AddressSearch from "@/components/cart/AddressSearch";
import { mapsReverse, mapsGeocode, mapsRoute, googleMapsLink, type ResolvedPlace } from "@/lib/maps";
import { useOrderFees, applicableFees } from "@/hooks/useOrderFees";
import { usePaymentSettings, useSellerPaymentAccounts, resolvePaymentTarget } from "@/hooks/usePaymentSettings";

interface SavedAddress {
  id: string;
  label: string;
  address: string;
  description: string;
  lat: number;
  lng: number;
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
          aria-label={initial ? "Edit note" : "Add note"}
          className={`flex h-9 w-9 items-center justify-center rounded-xl border text-muted-foreground hover:bg-muted ${initial ? "border-primary/40 text-primary" : "border-border"}`}
        >
          <MessageSquarePlus className="h-4 w-4" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-3" align="end">
        <Label className="text-xs font-semibold">{initial ? "Edit note" : "Add note for vendor"}</Label>
        <p className="text-[10px] text-muted-foreground mt-0.5">
          Tell the seller anything specific about this item — max {MAX_WORDS} words.
        </p>
        <Textarea
          value={val}
          onChange={(e) => setVal(e.target.value.slice(0, 2400))}
          placeholder="e.g. choose ripe ones, deliver in a plastic bag…"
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
  const { cart, isOpen, setIsOpen, itemCount, total, updateQuantity, updateNote, removeItem, clearCart } = useCart();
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

  const [transportRules, setTransportRules] = useState<any[]>([]);
  const [sellerMap, setSellerMap] = useState<Record<string, string>>({});
  const { calculateCommission, loading: commissionLoading } = useCommissionCalculator();

  useEffect(() => {
    Promise.all([
      supabase.from("platform_fees").select("*").limit(1).single(),
      supabase.from("transport_quantity_rules").select("*").order("min_qty", { ascending: true }),
    ]).then(([{ data: feesData }, { data: rulesData }]) => {
      if (feesData) setFees({
        delivery_mode: (feesData as any).delivery_mode || "calculated",
        delivery_base_price: (feesData as any).delivery_base_price || 1500,
        delivery_base_km: Number((feesData as any).delivery_base_km || 3),
        delivery_extra_per_km: (feesData as any).delivery_extra_per_km || 300,
        min_order_amount: (feesData as any).min_order_amount || 0,
        free_delivery_threshold: Number((feesData as any).free_delivery_threshold || 0),
      });
      setTransportRules(rulesData || []);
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

  // Calculate distance-based transport
  const calculateDistanceCost = () => {
    if (fees.delivery_mode === "negotiable") return 0;
    if (distanceKm <= 0) return 0;
    const baseKm = Number(fees.delivery_base_km);
    if (distanceKm <= baseKm) return fees.delivery_base_price;
    return fees.delivery_base_price + Math.round((distanceKm - baseKm) * fees.delivery_extra_per_km);
  };

  // Calculate quantity-based transport fee
  const calculateQuantityFee = () => {
    if (!cart || transportRules.length === 0) return 0;
    const totalQty = cart.items.reduce((s, i) => s + i.quantity * i.unit_quantity, 0);
    const match = transportRules.find((r: any) => totalQty >= Number(r.min_qty) && totalQty <= Number(r.max_qty));
    return match ? Number(match.extra_cost) : 0;
  };

  const distanceCost = calculateDistanceCost();
  const quantityFee = calculateQuantityFee();
  const rawTransportFee = distanceCost + quantityFee;
  const freeDeliveryActive = fees.free_delivery_threshold > 0 && total >= fees.free_delivery_threshold && fees.delivery_mode === "calculated";
  const transportFee = freeDeliveryActive ? 0 : rawTransportFee;

  // Commission calculation — pass unit prices + sellerId for per-product calculation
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
  const [checkoutStep, setCheckoutStep] = useState<1 | 2>(1);
  // Structured Rwandan address parts (used for "current location" and "different location")
  const [addrDistrict, setAddrDistrict] = useState("");
  const [addrSector, setAddrSector] = useState("");
  const [addrCell, setAddrCell] = useState("");
  const [addrVillage, setAddrVillage] = useState("");
  const [addrStreet, setAddrStreet] = useState("");

  const needsStructuredAddress =
    (fulfillmentType === "deliver_self" || fulfillmentType === "deliver_other") &&
    (deliveryMode === "current" || deliveryMode === "new");

  const structuredAddress = [addrStreet, addrVillage && `${addrVillage} village`, addrCell && `${addrCell} cell`, addrSector && `${addrSector} sector`, addrDistrict && `${addrDistrict} district`]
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
      // Fresh, high-accuracy device GPS only — never a cached, IP or default position.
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
      // Reverse geocoding returns the nearest address point — keep the exact device coordinates.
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
    setAddrDistrict("");
    setAddrSector("");
    setAddrCell("");
    setAddrVillage("");
    setAddrStreet("");
    setCheckoutStep(1);
    setCheckoutOpen(true);
    setPaymentTxId("");
    setPaymentAmount("");
  };

  /** Validates step 1 (delivery details). Returns an error message or null. */
  const validateDelivery = (): string | null => {
    const transportPaidOnDelivery = fees.delivery_mode === "negotiable";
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
    if (requiresAddress && !transportPaidOnDelivery) {
      if (deliveryLat == null || deliveryLng == null) return "Please share your location or pick your address from the Google Maps search so we can calculate delivery";
      if (calculatingDistance) return "Please wait — we're calculating the delivery fee for your location";
      if (distanceError || !quoteId) return distanceError || "Delivery distance is not calculated yet. Please retry or choose another location.";
    }
    return null;
  };

  const goToPaymentStep = () => {
    const err = validateDelivery();
    if (err) { toast.error(err); return; }
    setCheckoutStep(2);
  };

  const handleConfirmPayment = async () => {
    if (submitting) return; // guard against duplicate order / payment submissions
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      toast.error("You're offline", {
        description: "An internet connection is required to place an order. Your cart and details are saved — try again once you're back online.",
      });
      return;
    }
    const deliveryError = validateDelivery();
    if (deliveryError) { setCheckoutStep(1); toast.error(deliveryError); return; }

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

      const rawFinalDistanceCost = (fees.delivery_mode === "negotiable" || !isDelivery) ? 0 : (
        finalDistance <= Number(fees.delivery_base_km) ? fees.delivery_base_price :
        fees.delivery_base_price + Math.round((finalDistance - Number(fees.delivery_base_km)) * fees.delivery_extra_per_km)
      );
      const rawFinalQuantityFee = isDelivery ? quantityFee : 0;
      const rawFinalTransport = rawFinalDistanceCost + rawFinalQuantityFee;
      const finalFreeDelivery = fees.free_delivery_threshold > 0 && total >= fees.free_delivery_threshold && fees.delivery_mode === "calculated";
      const finalTransport = finalFreeDelivery ? 0 : rawFinalTransport;
      const finalDistanceCost = finalFreeDelivery ? 0 : rawFinalDistanceCost;
      const finalQuantityFee = finalFreeDelivery ? 0 : rawFinalQuantityFee;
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
          if (label) parts.push(`📍 ${label}`);
          if (deliveryDescription.trim()) parts.push(deliveryDescription.trim());
          return parts.join("\n");
        })(),
        delivery_lat: isDelivery ? finalLat : null,
        delivery_lng: isDelivery ? finalLng : null,
        delivery_distance_km: isDelivery ? finalDistance : null,
        delivery_quote_id: isDelivery ? quoteId : null,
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
      setCheckoutOpen(false);
      setSuccessOpen(true);
    } catch {
      toast.error("Something went wrong");
    }
    setSubmitting(false);
  };

  // Fetch product images for cart items so the rows show thumbnails
  const [productImages, setProductImages] = useState<Record<string, string>>({});
  useEffect(() => {
    const ids = [...new Set((cart?.items || []).map((i) => i.product_id).filter(Boolean))];
    if (ids.length === 0) { setProductImages({}); return; }
    supabase.from("products").select("id, image_url").in("id", ids).then(({ data }) => {
      const map: Record<string, string> = {};
      (data || []).forEach((p: any) => { if (p.image_url) map[p.id] = p.image_url; });
      setProductImages(map);
    });
  }, [cart?.items.length]);

  const addressFields = (
    <div className="space-y-3 rounded-lg border bg-muted/20 p-3">
      <p className="text-xs text-muted-foreground">
        Tell us exactly where to bring your order. Fill in your administrative location, then add a landmark
        description so the driver can find the door without calling.
      </p>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <Label className="text-xs">District <span className="text-destructive">*</span></Label>
          <Input value={addrDistrict} onChange={e => setAddrDistrict(e.target.value)} placeholder="e.g. Gasabo" className="mt-1" />
        </div>
        <div>
          <Label className="text-xs">Sector <span className="text-destructive">*</span></Label>
          <Input value={addrSector} onChange={e => setAddrSector(e.target.value)} placeholder="e.g. Kimironko" className="mt-1" />
        </div>
        <div>
          <Label className="text-xs">Cell <span className="text-muted-foreground">(optional)</span></Label>
          <Input value={addrCell} onChange={e => setAddrCell(e.target.value)} placeholder="e.g. Bibare" className="mt-1" />
        </div>
        <div>
          <Label className="text-xs">Village <span className="text-muted-foreground">(optional)</span></Label>
          <Input value={addrVillage} onChange={e => setAddrVillage(e.target.value)} placeholder="e.g. Nyagatovu" className="mt-1" />
        </div>
      </div>
      <div>
        <div className="flex items-center justify-between gap-2">
          <Label className="text-xs">Street address or nearest landmark <span className="text-destructive">*</span></Label>
          <Button type="button" variant="ghost" size="sm" onClick={getCurrentLocation} disabled={gettingLocation} className="h-6 px-2 text-[11px] text-primary">
            {gettingLocation ? (
              <div className="h-3 w-3 animate-spin rounded-full border-2 border-primary border-t-transparent mr-1" />
            ) : (
              <Navigation className="h-3 w-3 mr-1" />
            )}
            📍 Share my location
          </Button>
        </div>
        <Input value={addrStreet} onBlur={geocodeTyped} onChange={e => setAddrStreet(e.target.value)} placeholder="e.g. KG 11 Ave, opposite Simba Supermarket" className="mt-1" />
        <p className="mt-1 text-[10px] text-muted-foreground">Auto-filled from Google Maps / GPS — you can always edit it.</p>
      </div>

      <div>
        <Label className="text-xs">Description <span className="text-destructive">*</span></Label>
        <Textarea value={deliveryDescription} onChange={e => setDeliveryDescription(e.target.value)} rows={2} placeholder="e.g. Blue gate, third house after the pharmacy. Call when you reach the junction." className="mt-1" />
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
          side="bottom"
          className="h-[92vh] sm:h-auto sm:max-h-[100vh] sm:rounded-none sm:right-0 sm:left-auto sm:top-0 sm:bottom-0 sm:w-full sm:max-w-md lg:max-w-lg p-0 rounded-t-3xl flex flex-col gap-0 bg-gradient-to-b from-background via-background to-muted/30"
        >
          {/* Drag handle (mobile) */}
          <div className="flex justify-center pt-3 pb-1 sm:hidden">
            <div className="h-1.5 w-10 rounded-full bg-muted" />
          </div>

          {/* Header */}
          <div className="flex items-center justify-between px-4 pb-3 pt-2 sm:pt-4 sm:border-b">
            <button
              onClick={() => setIsOpen(false)}
              aria-label="Close cart"
              className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-muted"
            >
              <Trash2 className="h-0 w-0" />
              <span className="text-2xl leading-none">×</span>
            </button>
            <div className="flex flex-col items-center min-w-0">
              <h2 className="text-lg font-bold text-foreground leading-tight">Your cart</h2>
              {marketName && (
                <p className="text-xs text-muted-foreground truncate max-w-[200px]">{marketName}</p>
              )}
            </div>
            <div className="w-9" />
          </div>

          {!cart || cart.items.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-4 text-muted-foreground px-6">
              <ShoppingBag className="h-16 w-16 opacity-30" />
              <p className="text-lg font-medium">Your cart is empty</p>
              <p className="text-sm text-center">Add items from any market to get started</p>
            </div>
          ) : (
            <>
              {/* Items meta + Add more */}
              <div className="flex items-center justify-between px-4 pb-2">
                <span className="text-base font-bold text-foreground">{itemCount} items</span>
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-full border-primary text-primary hover:bg-primary/10 hover:text-primary px-5"
                  onClick={() => {
                    if (cart?.market_id) {
                      setIsOpen(false);
                      navigate(`/markets/${cart.market_id}`);
                    } else {
                      setIsOpen(false);
                    }
                  }}
                >
                  Add more
                </Button>
              </div>

              {/* Items list */}
              <div className="flex-1 overflow-y-auto px-4 pt-2">
                <ul className="space-y-5">
                  <AnimatePresence>
                    {cart.items.map((item) => {
                      const img = productImages[item.product_id];
                      return (
                        <motion.li
                          key={item.id}
                          layout
                          initial={{ opacity: 0, x: 20 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: -20 }}
                          className="flex items-start gap-3"
                        >
                          {/* Image */}
                          <div className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl bg-muted">
                            {img ? (
                              <img src={img} alt={item.product_name} className="h-full w-full object-cover" />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-2xl">🛒</div>
                            )}
                          </div>
                          {/* Name + stepper */}
                          <div className="flex flex-1 flex-col gap-2 min-w-0">
                            <p className="text-base font-medium text-foreground line-clamp-2 leading-tight">
                              {item.product_name}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {item.unit_price.toLocaleString()} RWF / {item.unit_quantity > 1 ? `${item.unit_quantity} ` : ""}{item.unit}
                            </p>
                            <CartNoteDisplay note={item.note} />
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => {
                                  if (item.quantity <= 1) removeItem(item.id);
                                  else updateQuantity(item.id, item.quantity - 1);
                                }}
                                aria-label="Decrease"
                                className="flex h-9 w-9 items-center justify-center rounded-xl bg-muted text-foreground hover:bg-muted/70"
                              >
                                <Minus className="h-4 w-4" />
                              </button>
                              <Input
                                type="number"
                                min={1}
                                value={item.quantity}
                                onChange={(e) => {
                                  const v = parseInt(e.target.value, 10);
                                  if (!isNaN(v) && v >= 1) updateQuantity(item.id, v);
                                }}
                                onBlur={(e) => {
                                  const v = parseInt(e.target.value, 10);
                                  if (isNaN(v) || v < 1) updateQuantity(item.id, 1);
                                }}
                                className="h-9 w-16 text-center text-base font-semibold px-1"
                                aria-label="Quantity"
                              />
                              <button
                                onClick={() => updateQuantity(item.id, item.quantity + 1)}
                                aria-label="Increase"
                                className="flex h-9 w-9 items-center justify-center rounded-xl bg-muted text-foreground hover:bg-muted/70"
                              >
                                <Plus className="h-4 w-4" />
                              </button>
                              <NoteButton itemId={item.id} initial={item.note || ""} onSave={updateNote} />
                            </div>
                          </div>
                          {/* Price + delete */}
                          <div className="shrink-0 flex flex-col items-end gap-2">
                            <p className="text-base font-semibold text-foreground whitespace-nowrap">
                              RWF {(item.unit_price * item.quantity).toLocaleString()}
                            </p>
                            <button
                              onClick={() => removeItem(item.id)}
                              aria-label="Remove item"
                              className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </motion.li>
                      );
                    })}
                  </AnimatePresence>
                </ul>
              </div>

              {/* Footer */}
              <div className="border-t bg-background/95 backdrop-blur px-4 pt-4 pb-5 space-y-3 shadow-[0_-4px_24px_rgba(0,0,0,0.04)]">
                <div className="rounded-2xl bg-muted/40 p-3 space-y-1.5 text-sm">
                  <div className="flex justify-between text-muted-foreground">
                    <span>Subtotal ({itemCount} items)</span>
                    <span className="font-medium text-foreground">{total.toLocaleString()} RWF</span>
                  </div>
                  {showCommissionToBuyer && buyerCommission > 0 && (
                    <div className="flex justify-between text-muted-foreground">
                      <span>Service Fee{commissionResult.commissionMode === "shared" ? " (your share)" : ""}</span>
                      <span>{buyerCommission.toLocaleString()} RWF</span>
                    </div>
                  )}
                  {fees.delivery_mode === "calculated" ? (
                    <div className="flex justify-between text-muted-foreground">
                      <span>Transport {distanceKm > 0 ? `(${distanceKm}km)` : ""}</span>
                      {freeDeliveryActive ? (
                        <span className="text-primary font-semibold">FREE 🎉</span>
                      ) : (
                        <span>{transportFee.toLocaleString()} RWF</span>
                      )}
                    </div>
                  ) : (
                    <div className="flex justify-between text-amber-600">
                      <span>Transport</span><span>Paid on delivery</span>
                    </div>
                  )}
                  {fees.free_delivery_threshold > 0 && !freeDeliveryActive && fees.delivery_mode === "calculated" && (
                    <div className="text-[11px] text-primary">
                      Add {(fees.free_delivery_threshold - total).toLocaleString()} RWF more for free delivery
                    </div>
                  )}
                  {activeExtraFees.map(f => (
                    <div key={f.id} className="flex justify-between text-muted-foreground"><span>{f.name}</span><span>{f.amount.toLocaleString()} RWF</span></div>
                  ))}
                  <div className="flex items-center justify-between border-t pt-2 mt-1">
                    <span className="text-base font-bold text-foreground">Total to Pay</span>
                    <span className="text-lg font-extrabold text-primary">
                      {grandTotal.toLocaleString()} RWF
                    </span>
                  </div>
                </div>

                {/* Live commission breakdown — shows which rule (seller-in-market / market / global) applied */}
                {(commissionResult.appliedRules?.length || 0) > 0 && commissionResult.totalCommission > 0 && (
                  <details className="rounded-2xl border bg-muted/20 px-3 py-2 text-xs group">
                    <summary className="cursor-pointer list-none flex items-center justify-between text-muted-foreground font-medium">
                      <span>Commission breakdown ({commissionResult.appliedRules!.length} rule{commissionResult.appliedRules!.length > 1 ? "s" : ""} applied)</span>
                      <span className="text-primary group-open:rotate-180 transition-transform">▾</span>
                    </summary>
                    <div className="mt-2 space-y-2">
                      {commissionResult.appliedRules!.map((r, i) => {
                        const sellerShort = r.sellerId ? r.sellerId.slice(0, 6) : null;
                        return (
                          <div key={i} className="rounded-lg bg-background border p-2">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                  r.scope === "seller-in-market" ? "bg-primary/15 text-primary"
                                  : r.scope === "market" ? "bg-accent/15 text-accent-foreground"
                                  : "bg-muted text-muted-foreground"
                                }`}>{scopeLabels[r.scope]}</span>
                                {sellerShort && <span className="text-muted-foreground font-mono text-[10px]">seller {sellerShort}</span>}
                              </div>
                              <span className="font-semibold text-foreground">{r.commissionTotal.toLocaleString()} RWF</span>
                            </div>
                            <p className="text-[10px] text-muted-foreground mt-1">
                              {commissionModeLabels[r.mode] || r.mode} · {getCalculationMethodLabel(r.method, r.mode)}
                            </p>
                          </div>
                        );
                      })}
                      <p className="text-[10px] text-muted-foreground italic pt-1 border-t">
                        Resolution order: seller-in-market → market → global.
                      </p>
                    </div>
                  </details>
                )}

                <p className="text-xs text-muted-foreground leading-relaxed">
                  By continuing, you agree to share your cart, profile name and phone number with the
                  business so it can confirm your order and total price, including any tax, fees and
                  discounts
                </p>
                {fees.min_order_amount > 0 && total < fees.min_order_amount && (
                  <p className="text-xs text-destructive">
                    Minimum order: {fees.min_order_amount.toLocaleString()} RWF
                  </p>
                )}
                <Button
                  size="lg"
                  className="w-full h-12 rounded-full text-base font-semibold shadow-lg"
                  onClick={handleCheckout}
                  disabled={fees.min_order_amount > 0 && total < fees.min_order_amount}
                >
                  Place order · {grandTotal.toLocaleString()} RWF
                </Button>
                <Button variant="ghost" className="w-full text-xs h-8" size="sm" onClick={clearCart}>
                  Clear cart
                </Button>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      {/* Checkout Dialog */}
      <Dialog open={checkoutOpen} onOpenChange={setCheckoutOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Smartphone className="h-5 w-5 text-primary" />
              Checkout
            </DialogTitle>
            <DialogDescription>
              {checkoutStep === 1 ? "Step 1 of 2 — Delivery details" : "Step 2 of 2 — Review summary & pay"}
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-2 pb-1">
            {[1, 2].map((n) => (
              <div key={n} className="flex items-center gap-2 flex-1">
                <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${checkoutStep >= n ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>{n}</span>
                <span className={`text-xs font-medium ${checkoutStep >= n ? "text-foreground" : "text-muted-foreground"}`}>{n === 1 ? "Delivery" : "Summary & payment"}</span>
                {n === 1 && <div className={`h-px flex-1 ${checkoutStep > 1 ? "bg-primary" : "bg-border"}`} />}
              </div>
            ))}
          </div>
          <div className="space-y-5">
            {checkoutStep === 1 && (
            <>
            {fees.delivery_mode === "negotiable" && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                <div className="flex items-start gap-2">
                  <MapPin className="h-4 w-4 mt-0.5 shrink-0 text-amber-700" />
                  <div>
                    <p className="font-semibold">Transport is paid on delivery</p>
                    <p className="text-xs mt-0.5">
                      We still need to know where to bring your order. Pick a saved address, use your current
                      location, or describe a new one — the driver agrees the transport price with you on arrival.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Fulfillment options */}

            <div className="space-y-2">
              <h4 className="font-semibold text-foreground text-sm">How should we get this to you?</h4>
              <RadioGroup value={fulfillmentType} onValueChange={(v: any) => setFulfillmentType(v)} className="grid gap-2">
                {[
                  { v: "deliver_self", title: "Deliver to me", desc: "I will receive the order at my address." },
                  { v: "deliver_other", title: "Deliver to someone else", desc: "Provide the recipient's details." },
                  { v: "self_pickup", title: "I'll pick up from the market", desc: "No delivery needed." },
                ].map((o) => (
                  <label
                    key={o.v}
                    htmlFor={`ff-${o.v}`}
                    className={`flex items-start gap-2 rounded-lg border p-2.5 cursor-pointer transition-colors ${fulfillmentType === o.v ? "border-primary bg-primary/5" : "border-border hover:border-primary/40"}`}
                  >
                    <RadioGroupItem value={o.v} id={`ff-${o.v}`} className="mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground">{o.title}</p>
                      <p className="text-xs text-muted-foreground">{o.desc}</p>
                    </div>
                  </label>
                ))}
              </RadioGroup>
              {fulfillmentType === "deliver_other" && (
                <div className="grid gap-2 sm:grid-cols-2 pt-1">
                  {true && (
                    <div>
                      <Label className="text-xs">Recipient full name</Label>
                      <Input value={recipientName} onChange={(e) => setRecipientName(e.target.value)} placeholder="e.g. Jane Uwase" className="mt-1" />
                    </div>
                  )}
                  <div>
                    <Label className="text-xs">Recipient phone</Label>
                    <Input value={recipientPhone} onChange={(e) => setRecipientPhone(e.target.value)} placeholder="+250 78…" className="mt-1" />
                  </div>
                </div>
              )}
              {fulfillmentType === "self_pickup" && (
                <div>
                  <Label className="text-xs">Notes (optional)</Label>
                  <Textarea value={pickupNote} onChange={(e) => setPickupNote(e.target.value)} rows={2} placeholder="Anything the vendor should know…" className="mt-1" />
                </div>
              )}
            </div>

            {/* Delivery Address — hidden when self-pickup / call-pickup */}
            {fulfillmentType !== "self_pickup" && (
            <div className="space-y-3">


              <h4 className="font-semibold text-foreground text-sm flex items-center gap-2">
                <MapPin className="h-4 w-4 text-primary" /> Delivery Address
              </h4>
              <RadioGroup value={deliveryMode} onValueChange={(v: "saved" | "current" | "new") => {
                setDeliveryMode(v);
                if (v !== "saved") { setSelectedSavedAddress(""); }
                if (v === "saved" && selectedSavedAddress) {
                  const addr = savedAddresses.find(a => a.id === selectedSavedAddress);
                  if (addr) { setDeliveryAddress(addr.description ? `${addr.address} — ${addr.description}` : addr.address); setDeliveryLat(addr.lat); setDeliveryLng(addr.lng); }
                } else {
                  setDeliveryAddress(""); setDeliveryLat(null); setDeliveryLng(null);
                }
              }}>
                {savedAddresses.length > 0 && (
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="saved" id="loc-saved" />
                    <Label htmlFor="loc-saved" className="text-sm">Saved address</Label>
                  </div>
                )}
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="current" id="loc-current" />
                  <Label htmlFor="loc-current" className="text-sm">Use my current location</Label>
                </div>
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="new" id="loc-new" />
                  <Label htmlFor="loc-new" className="text-sm">Delivery to Different Location</Label>
                </div>
              </RadioGroup>

              {deliveryMode === "saved" && savedAddresses.length > 0 && (
                <div className="space-y-2 max-h-[200px] overflow-y-auto">
                  {savedAddresses.map(addr => (
                    <button key={addr.id} type="button" onClick={() => {
                      setSelectedSavedAddress(addr.id);
                      setDeliveryAddress(addr.description ? `${addr.address} — ${addr.description}` : addr.address);
                      setDeliveryLat(addr.lat); setDeliveryLng(addr.lng);
                    }} className={`w-full text-left rounded-lg border p-3 transition-all ${selectedSavedAddress === addr.id ? "border-primary bg-primary/5" : "border-border hover:border-primary/40"}`}>
                      <div className="flex items-start gap-2">
                        <Star className={`h-4 w-4 mt-0.5 shrink-0 ${selectedSavedAddress === addr.id ? "text-primary fill-primary" : "text-muted-foreground"}`} />
                        <div>
                          <p className="text-sm font-medium text-foreground">{addr.label || "Saved Address"}</p>
                          <p className="text-xs text-muted-foreground">{addr.address}</p>
                          {addr.description && <p className="text-xs text-primary mt-0.5">📍 {addr.description}</p>}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {(deliveryMode === "current" || deliveryMode === "new") && (
                <div className="space-y-3">
                  {deliveryMode === "new" && (
                    <div>
                      <Label className="text-xs">Address label (e.g. "Home", "Office")</Label>
                      <Input value={newAddressLabel} onChange={e => setNewAddressLabel(e.target.value)} placeholder="Home" className="mt-1" />
                    </div>
                  )}
                  <Button type="button" variant="outline" size="sm" onClick={getCurrentLocation} disabled={gettingLocation} className="w-full">
                    {gettingLocation ? <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent mr-2" /> : <Navigation className="h-4 w-4 mr-2" />}
                    {deliveryLat != null && locationSource === "gps" ? "Refresh my shared location" : "📍 Share my location"}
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
                      {locationError} — search your address above instead.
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

              {fees.delivery_mode !== "negotiable" && (
                <div className={`rounded-lg border p-3 text-sm ${distanceError ? "border-destructive/40 bg-destructive/5" : "bg-muted/30"}`}>
                  {calculatingDistance ? (
                    <p className="text-muted-foreground flex items-center gap-2"><span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-primary border-t-transparent" /> Calculating driving distance…</p>
                  ) : distanceError ? (
                    <div className="space-y-1.5">
                      <p className="text-destructive text-xs flex items-start gap-1.5"><AlertCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" />{distanceError}</p>
                      {deliveryLat != null && deliveryLng != null && (
                        <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={() => calculateRoute(deliveryLat, deliveryLng)}>Retry</Button>
                      )}
                    </div>
                  ) : quoteId ? (
                    <div className="space-y-0.5">
                      <div className="flex justify-between"><span className="text-muted-foreground">Distance</span><span className="font-medium text-foreground">{distanceKm} km{durationMin ? ` · ~${durationMin} min` : ""}</span></div>
                      <div className="flex justify-between"><span className="text-muted-foreground">Delivery fee</span><span className="font-medium text-foreground">{transportFee.toLocaleString()} RWF</span></div>
                      {activeExtraFees.map(f => (
                        <div key={f.id} className="flex justify-between"><span className="text-muted-foreground">{f.name}</span><span className="font-medium text-foreground">{f.amount.toLocaleString()} RWF</span></div>
                      ))}
                      <div className="flex justify-between border-t pt-1 mt-1 font-semibold"><span>Total</span><span className="text-primary">{grandTotal.toLocaleString()} RWF</span></div>
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">Choose a location to see the delivery fee.</p>
                  )}
                </div>
              )}
            </div>
            )}


            </>
            )}

            {checkoutStep === 2 && (
            <>
            {/* Order Summary */}
            <div className="rounded-xl border bg-muted/30 p-4 space-y-2">
              <h4 className="font-semibold text-foreground text-sm">Order Summary</h4>
              {cart?.items.map(item => (
                <div key={item.id} className="flex justify-between text-sm">
                  <span className="text-foreground">{item.product_name} × {item.quantity}</span>
                  <span className="font-medium text-foreground">{(item.unit_price * item.quantity).toLocaleString()} RWF</span>
                </div>
              ))}
              <div className="border-t pt-2 mt-2 space-y-1 text-sm">
                <div className="flex justify-between text-muted-foreground"><span>Subtotal</span><span>{total.toLocaleString()} RWF</span></div>
                {showCommissionToBuyer && buyerCommission > 0 && (
                  <div className="flex justify-between text-muted-foreground">
                    <span>Service Fee{commissionResult.commissionMode === "shared" ? " (your share)" : ""}</span>
                    <span>{buyerCommission.toLocaleString()} RWF</span>
                  </div>
                )}
                {fees.delivery_mode === "calculated" ? (
                  fulfillmentType === "self_pickup" ? null : <div className="flex justify-between text-muted-foreground"><span>Delivery fee ({calculatingDistance ? "..." : distanceKm > 0 ? `${distanceKm}km` : "—"})</span><span>{transportFee.toLocaleString()} RWF</span></div>
                ) : (
                  <div className="flex justify-between text-amber-600"><span>Transport</span><span className="text-xs">Paid on delivery</span></div>
                )}
                {activeExtraFees.map(f => (
                  <div key={f.id} className="flex justify-between text-muted-foreground"><span>{f.name}</span><span>{f.amount.toLocaleString()} RWF</span></div>
                ))}
                <div className="flex justify-between font-bold text-foreground border-t pt-1"><span>Total to Pay</span><span className="text-primary">{grandTotal.toLocaleString()} RWF</span></div>
              </div>
            </div>

            {/* Delivery recap */}
            <div className="rounded-xl border p-3 text-sm space-y-1">
              <div className="flex items-center justify-between">
                <h4 className="font-semibold text-foreground text-sm">Delivery details</h4>
                <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setCheckoutStep(1)}>Edit</Button>
              </div>
              <p className="text-xs text-muted-foreground">
                {fulfillmentType === "deliver_self" ? "Deliver to me"
                  : fulfillmentType === "deliver_other" ? `Deliver to ${recipientName || "someone else"} (${recipientPhone})`
                  : "Self pickup from the market"}
              </p>
              {finalDeliveryAddress && <p className="text-xs text-foreground">{finalDeliveryAddress}</p>}
              {deliveryDescription.trim() && <p className="text-xs text-muted-foreground italic">{deliveryDescription.trim()}</p>}
            </div>

            {/* Payment */}
            <div className="rounded-xl border-2 border-dashed border-primary/30 bg-primary/5 p-4 text-center space-y-2">
              <p className="text-sm text-muted-foreground">
                {paymentTarget.direct ? "Send payment directly to the seller:" : "Send payment to Mobile Money:"}
              </p>
              {paymentTarget.number ? (
                <>
                  <p className="text-2xl font-bold text-foreground tracking-wider">{paymentTarget.number}</p>
                  <p className="text-sm font-medium text-foreground">{paymentTarget.name}</p>
                </>
              ) : (
                <p className="text-sm font-medium text-amber-700">
                  No payment number configured yet — please contact support before paying.
                </p>
              )}
              <p className="text-lg font-bold text-primary">{grandTotal.toLocaleString()} RWF</p>
              {paymentSettings.instructions && (
                <p className="text-xs text-muted-foreground whitespace-pre-line">{paymentSettings.instructions}</p>
              )}
              {paymentTarget.direct && (
                <p className="text-[11px] text-emerald-700">This seller collects payments on their own number.</p>
              )}
            </div>
            <div>
              <Label className="text-sm font-medium text-foreground">Payment Transaction ID</Label>
              <Input value={paymentTxId} onChange={e => setPaymentTxId(e.target.value)} placeholder="Enter MoMo transaction ID..." className="mt-1" />
            </div>
            <div>
              <Label className="text-sm font-medium text-foreground">Amount Paid (RWF)</Label>
              <Input value={paymentAmount} onChange={e => setPaymentAmount(e.target.value)} type="number" placeholder="Amount..." className="mt-1" />
            </div>
            </>
            )}
          </div>
          <DialogFooter>
            {checkoutStep === 1 ? (
              <>
                <Button variant="outline" onClick={() => setCheckoutOpen(false)}>Cancel</Button>
                <Button onClick={goToPaymentStep} disabled={calculatingDistance}>{calculatingDistance ? "Calculating delivery…" : "Continue to summary & payment"}</Button>
              </>
            ) : (
            <>
            <Button variant="outline" onClick={() => setCheckoutStep(1)}>Back</Button>
            <Button onClick={handleConfirmPayment} disabled={submitting || calculatingDistance || !paymentTxId.trim()}>
              {submitting ? (
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary-foreground border-t-transparent mr-2" />
              ) : (
                <CheckCircle2 className="mr-2 h-4 w-4" />
              )}
              Confirm Payment
            </Button>
            </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Success Dialog */}
      <Dialog open={successOpen} onOpenChange={setSuccessOpen}>
        <DialogContent className="max-w-sm text-center">
          <div className="flex flex-col items-center gap-4 py-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-amber-100">
              <CheckCircle2 className="h-8 w-8 text-amber-600" />
            </div>
            <h3 className="text-xl font-bold text-foreground">Order Placed!</h3>
            <p className="text-sm text-muted-foreground">
              Your order is awaiting payment confirmation by our admin. You'll be notified once your payment is verified.
            </p>
            {shopStatus.settings?.delivery_time_message && (
              <div className="w-full rounded-xl border border-primary/20 bg-primary/5 p-3 text-sm text-primary">
                ⏱️ {shopStatus.settings.delivery_time_message}
              </div>
            )}
            <Button className="w-full rounded-xl" onClick={() => setSuccessOpen(false)}>Done</Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default CartDrawer;
