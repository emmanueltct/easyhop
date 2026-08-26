import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Send } from "lucide-react";
import { useVillageCart } from "@/contexts/VillageCartContext";
import { useAuth } from "@/contexts/AuthContext";
import { useVillageSettings } from "@/hooks/useVillageSettings";
import { toast } from "sonner";
import { computePricing, vendorPricingFromRow, embeddedUnitMarkup } from "@/lib/village-pricing";
import VillageBuyerLayout from "@/components/village/VillageBuyerLayout";

const normalizePhone = (raw: string) => {
  let phone = (raw || "").replace(/\D/g, "");
  if (phone.startsWith("00")) phone = phone.slice(2);
  if (phone.startsWith("0")) phone = "250" + phone.slice(1);
  if (phone.length === 9) phone = "250" + phone;
  return phone;
};

const VillageCheckout = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const cart = useVillageCart();
  const { settings } = useVillageSettings();
  const [vendor, setVendor] = useState<any>(null);
  const [area, setArea] = useState<any>(null);
  const [sector, setSector] = useState<any>(null);
  const [district, setDistrict] = useState<any>(null);

  // Buyer
  const [buyerName, setBuyerName] = useState("");
  const [buyerPhone, setBuyerPhone] = useState("");

  // Delivery
  const [deliveryChoice, setDeliveryChoice] = useState<"delivery" | "self_pickup">("delivery");
  const [deliveryLocation, setDeliveryLocation] = useState("");
  const [deliveryDescription, setDeliveryDescription] = useState("");

  // Payment
  const [payerSame, setPayerSame] = useState<"same" | "different">("same");
  const [payerName, setPayerName] = useState("");
  const [payerPhone, setPayerPhone] = useState("");

  // Receiver
  const [receiverSame, setReceiverSame] = useState<"same" | "different">("same");
  const [receiverName, setReceiverName] = useState("");
  const [receiverPhone, setReceiverPhone] = useState("");

  const [paid, setPaid] = useState<number | "">("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!cart.vendor_id) return;
    (async () => {
      const { data: v } = await supabase.from("village_vendors").select("id,business_area_id,name,business_name,phone,commission_percent,blocked,created_at,updated_at,transport_mode,transport_fixed_amount,transport_free_above,transport_rules,commission_mode,commission_payer,commission_fixed_amount,commission_rules,commission_buyer_share,commission_vendor_share").eq("id", cart.vendor_id).maybeSingle();
      setVendor(v);
      if (v) {
        const { data: a } = await supabase.from("village_business_areas").select("*").eq("id", v.business_area_id).maybeSingle();
        setArea(a);
        if (a) {
          const { data: s } = await supabase.from("village_sectors").select("*").eq("id", a.sector_id).maybeSingle();
          setSector(s);
          if (s) {
            const { data: d } = await supabase.from("village_districts").select("*").eq("id", s.district_id).maybeSingle();
            setDistrict(d);
          }
        }
      }
    })();
  }, [cart.vendor_id]);

  useEffect(() => {
    if (user?.email && !buyerName) {
      supabase.from("profiles").select("full_name, phone").eq("user_id", user.id).maybeSingle().then(({ data }) => {
        if (data?.full_name) setBuyerName(data.full_name);
        if (data?.phone) setBuyerPhone(data.phone);
      });
    }
  }, [user]);

  const subtotal = useMemo(() => cart.items.reduce((s, it) => s + it.quantity * it.unit_price, 0), [cart.items]);
  const pricingCfg = useMemo(() => vendorPricingFromRow(vendor || {}), [vendor]);

  // Force self-pickup if vendor offers no delivery
  useEffect(() => {
    if (pricingCfg.transport_mode === "self_pickup_only" && deliveryChoice !== "self_pickup") {
      setDeliveryChoice("self_pickup");
    }
  }, [pricingCfg.transport_mode]);

  const pricing = useMemo(
    () => computePricing(pricingCfg, { subtotal, distance_km: area?.distance_km ?? null, delivery_choice: deliveryChoice }),
    [pricingCfg, subtotal, area, deliveryChoice]
  );
  // Fallback to legacy area transport only when delivery + negotiable + no engine result
  const transport = deliveryChoice === "self_pickup"
    ? 0
    : (pricing.transport || (pricingCfg.transport_mode === "negotiable" ? (area?.transport_cost || 0) : 0));
  // For embedded mode, back-compute total commission from each item's markup so it
  // works for fixed / tiered too (subtotal already contains the markup).
  const commission = useMemo(() => {
    if (pricingCfg.commission_payer !== "embedded") return pricing.commission;
    return cart.items.reduce((s, it) => {
      // unit_price = base + markup → derive base = unit_price - markupForUnitPrice is hard;
      // markup is computed from the BASE; approximate by treating displayed unit_price as the embedded one.
      // For percentage: markup = unit_price * pct/(100+pct); for fixed: fixed; for tiered: match by base.
      const up = it.unit_price;
      let perUnit = 0;
      if (pricingCfg.commission_mode === "global_percentage") {
        const p = Number(pricingCfg.commission_percent) || 0;
        perUnit = Math.round((up * p) / (100 + p));
      } else if (pricingCfg.commission_mode === "fixed") {
        perUnit = Math.max(0, Number(pricingCfg.commission_fixed_amount) || 0);
      } else {
        // tiered — best-effort using embedded unit price
        perUnit = embeddedUnitMarkup(pricingCfg, up);
      }
      return s + perUnit * it.quantity;
    }, 0);
  }, [pricingCfg, cart.items, pricing.commission]);
  // Embedded: commission is already inside subtotal, don't add again. Buyer/Shared add buyer share. Vendor: nothing extra.
  const buyerCommissionPart = pricingCfg.commission_payer === "buyer" ? commission
    : pricingCfg.commission_payer === "shared" ? Math.round((commission * (Number(pricingCfg.commission_buyer_share ?? 50)) ) / 100)
    : 0;
  const grandTotal = subtotal + transport + buyerCommissionPart;

  const buildMessage = () => {
    const itemsText = cart.items
      .map((it, i) => `${i + 1}. ${it.product_name} ${it.quantity}${it.unit} × ${it.unit_price} = ${it.quantity * it.unit_price}`)
      .join("\n");

    const finalPayerName = payerSame === "same" ? buyerName : payerName;
    const finalPayerPhone = payerSame === "same" ? buyerPhone : payerPhone;
    const finalReceiverName = receiverSame === "same" ? buyerName : receiverName;
    const finalReceiverPhone = receiverSame === "same" ? buyerPhone : receiverPhone;

    const transportLine = deliveryChoice === "self_pickup"
      ? `Transport: Self-pickup (0 RWF)`
      : `Transport: ${transport} RWF`;
    const locationLine = deliveryChoice === "self_pickup"
      ? `Pickup at vendor`
      : `Location: ${deliveryLocation}`;

    return [
      `🛒 NEW ORDER`,
      ``,
      `Buyer: ${buyerName} (${buyerPhone})`,
      `Paid by: ${finalPayerName} (${finalPayerPhone})`,
      deliveryChoice === "self_pickup" ? `Fulfilment: SELF-PICKUP` : `Deliver to: ${finalReceiverName} (${finalReceiverPhone})`,
      locationLine,
      deliveryDescription ? `Notes: ${deliveryDescription}` : null,
      ``,
      `Items:`,
      itemsText,
      ``,
      `Subtotal: ${subtotal} RWF`,
      transportLine,
      (pricingCfg.commission_payer === "buyer" || pricingCfg.commission_payer === "shared") && buyerCommissionPart > 0
        ? `Service fee: ${buyerCommissionPart} RWF`
        : null,
      `Total paid: ${grandTotal} RWF`,
    ].filter(Boolean).join("\n");
  };

  const validate = () => {
    if (!buyerName.trim() || !buyerPhone.trim()) return "Enter your name and phone";
    if (deliveryChoice === "delivery" && !deliveryLocation.trim()) return "Enter delivery location";
    if (payerSame === "different" && (!payerName.trim() || !payerPhone.trim())) return "Enter payer name and phone";
    if (deliveryChoice === "delivery" && receiverSame === "different" && (!receiverName.trim() || !receiverPhone.trim())) return "Enter receiver name and phone";
    if (Number(paid) !== grandTotal) return `Paid amount must be exactly ${grandTotal} RWF`;
    return null;
  };

  const submit = async () => {
    const err = validate();
    if (err) return toast.error(err);
    if (!vendor) return;

    // Open WhatsApp tab synchronously to preserve user gesture
    const waWindow = window.open("about:blank", "_blank", "noopener,noreferrer");

    setSubmitting(true);
    try {
      const { data: created, error } = await supabase.rpc("village_create_order" as any, {
        _order: {
          buyer_name: buyerName.trim(),
          buyer_phone: buyerPhone.trim(),
          vendor_id: vendor.id,
          subtotal, transport, commission,
          total_paid: Number(paid),
          delivery_location: deliveryChoice === "self_pickup" ? "Self-pickup at vendor" : deliveryLocation.trim(),
          delivery_description: deliveryDescription.trim() || null,
          payer_same: payerSame === "same",
          payer_name: payerSame === "different" ? payerName.trim() : null,
          payer_phone: payerSame === "different" ? payerPhone.trim() : null,
          receiver_same: receiverSame === "same",
          receiver_name: receiverSame === "different" ? receiverName.trim() : null,
          receiver_phone: receiverSame === "different" ? receiverPhone.trim() : null,
          commission_payer: pricingCfg.commission_payer,
          pricing_snapshot: {
            config: pricingCfg as any,
            context: { subtotal, distance_km: area?.distance_km ?? null, delivery_choice: deliveryChoice },
            result: pricing as any,
          },
        } as any,
        _items: cart.items.map((it) => ({
          product_id: it.product_id,
          vendor_product_id: it.vendor_product_id || null,
          product_name: it.product_name,
          unit: it.unit,
          quantity: it.quantity,
          unit_price: it.unit_price,
        })) as any,
      });
      if (error) throw error;
      const order = Array.isArray(created) ? (created[0] as any) : (created as any);
      if (!order?.id) throw new Error("Could not place the order. Please try again.");


      const trackUrl = `${window.location.origin}/village/track?phone=${encodeURIComponent(buyerPhone)}&code=${order.tracking_code}`;
      const fullMessage = `${buildMessage()}\n\nTracking code: ${order.tracking_code}\nTrack here: ${trackUrl}`;

      const phone = normalizePhone(vendor.phone || "");
      const url = `https://wa.me/${phone}?text=${encodeURIComponent(fullMessage)}`;
      if (waWindow) {
        waWindow.location.href = url;
        toast.success(`Order sent. Tracking code: ${order.tracking_code}`);
      } else {
        toast.error("Unable to open WhatsApp. Please check your browser settings or try again.");
        window.location.href = url;
      }
      cart.clear();
      navigate(`/village/track?phone=${encodeURIComponent(buyerPhone)}&code=${order.tracking_code}`);
    } catch (e: any) {
      if (waWindow) waWindow.close();
      toast.error(e.message || "Failed to submit order");
    } finally {
      setSubmitting(false);
    }
  };

  if (cart.items.length === 0) {
    return (
      <VillageBuyerLayout title="Confirm Order">
        <p className="text-center text-muted-foreground py-12">Your cart is empty.</p>
        <div className="text-center">
          <Button asChild><Link to="/village">Start shopping</Link></Button>
        </div>
      </VillageBuyerLayout>
    );
  }

  return (
    <VillageBuyerLayout
      title="Confirm Order"
      back={{ to: `/village/vendors/${cart.vendor_id}`, label: "Back to vendor" }}
    >
      <Card className="p-4 mb-4">
        <h3 className="font-semibold mb-2">Items</h3>
        {cart.items.map((it, i) => (
          <div key={i} className="flex justify-between text-sm py-1">
            <span>{i + 1}. {it.product_name} ({it.quantity}{it.unit})</span>
            <span>{it.quantity * it.unit_price} RWF</span>
          </div>
        ))}
        <div className="border-t mt-2 pt-2 space-y-1 text-sm">
          <div className="flex justify-between"><span>Subtotal</span><span>{subtotal} RWF</span></div>
          <div className="flex justify-between">
            <span>Transport{deliveryChoice === "self_pickup" ? " (Self-pickup)" : ""}</span>
            <span>{transport} RWF</span>
          </div>
          {pricingCfg.commission_payer === "buyer" && (
            <div className="flex justify-between"><span>Service fee</span><span>{commission} RWF</span></div>
          )}
          {pricingCfg.commission_payer === "shared" && buyerCommissionPart > 0 && (
            <div className="flex justify-between"><span>Service fee (your share)</span><span>{buyerCommissionPart} RWF</span></div>
          )}
          <div className="flex justify-between font-bold text-base border-t pt-2"><span>Total</span><span>{grandTotal} RWF</span></div>
        </div>
      </Card>

      <Card className="p-4 mb-4 space-y-3">
        <h3 className="font-semibold">Your details</h3>
        <Input placeholder="Full name" value={buyerName} onChange={(e) => setBuyerName(e.target.value)} maxLength={100} />
        <Input placeholder="Phone number" value={buyerPhone} onChange={(e) => setBuyerPhone(e.target.value)} maxLength={20} />
      </Card>

      <Card className="p-4 mb-4 space-y-3">
        <h3 className="font-semibold">Fulfilment</h3>
        <RadioGroup
          value={deliveryChoice}
          onValueChange={(v: any) => setDeliveryChoice(v)}
          className="grid sm:grid-cols-2 gap-2"
        >
          <label
            htmlFor="ful-delivery"
            className={`flex items-start gap-2 rounded-md border p-3 cursor-pointer ${deliveryChoice === "delivery" ? "border-primary bg-primary/5" : "border-border"} ${pricingCfg.transport_mode === "self_pickup_only" ? "opacity-50 pointer-events-none" : ""}`}
          >
            <RadioGroupItem value="delivery" id="ful-delivery" disabled={pricingCfg.transport_mode === "self_pickup_only"} />
            <div className="text-sm">
              <div className="font-medium">Delivery (default)</div>
              <div className="text-muted-foreground">Vendor arranges delivery — transport applies</div>
            </div>
          </label>
          <label
            htmlFor="ful-pickup"
            className={`flex items-start gap-2 rounded-md border p-3 cursor-pointer ${deliveryChoice === "self_pickup" ? "border-primary bg-primary/5" : "border-border"}`}
          >
            <RadioGroupItem value="self_pickup" id="ful-pickup" />
            <div className="text-sm">
              <div className="font-medium">Self-pickup</div>
              <div className="text-muted-foreground">I'll collect from vendor — transport is 0 RWF</div>
            </div>
          </label>
        </RadioGroup>

        {deliveryChoice === "delivery" ? (
          <>
            <Input placeholder="Delivery location *" value={deliveryLocation} onChange={(e) => setDeliveryLocation(e.target.value)} maxLength={200} />
            <Textarea placeholder="Delivery description (optional — landmarks, gate color, etc.)" value={deliveryDescription} onChange={(e) => setDeliveryDescription(e.target.value)} maxLength={500} />
          </>
        ) : (
          <Textarea placeholder="Pickup notes (optional — when you'll come, etc.)" value={deliveryDescription} onChange={(e) => setDeliveryDescription(e.target.value)} maxLength={500} />
        )}
      </Card>

      <Card className="p-4 mb-4 space-y-3">
        <h3 className="font-semibold">Payment</h3>
        <RadioGroup value={payerSame} onValueChange={(v: any) => setPayerSame(v)}>
          <div className="flex items-center gap-2"><RadioGroupItem value="same" id="pay-same" /><Label htmlFor="pay-same">Paid with same number</Label></div>
          <div className="flex items-center gap-2"><RadioGroupItem value="different" id="pay-diff" /><Label htmlFor="pay-diff">Paid with different number</Label></div>
        </RadioGroup>
        {payerSame === "different" && (
          <div className="space-y-2 pt-2">
            <Input placeholder="Payer name" value={payerName} onChange={(e) => setPayerName(e.target.value)} maxLength={100} />
            <Input placeholder="Payer phone" value={payerPhone} onChange={(e) => setPayerPhone(e.target.value)} maxLength={20} />
          </div>
        )}
      </Card>

      {deliveryChoice === "delivery" && (
        <Card className="p-4 mb-4 space-y-3">
          <h3 className="font-semibold">Delivery contact person</h3>
          <RadioGroup value={receiverSame} onValueChange={(v: any) => setReceiverSame(v)}>
            <div className="flex items-center gap-2"><RadioGroupItem value="same" id="rcv-same" /><Label htmlFor="rcv-same">Same as buyer</Label></div>
            <div className="flex items-center gap-2"><RadioGroupItem value="different" id="rcv-diff" /><Label htmlFor="rcv-diff">Different person</Label></div>
          </RadioGroup>
          {receiverSame === "different" && (
            <div className="space-y-2 pt-2">
              <Input placeholder="Receiver name" value={receiverName} onChange={(e) => setReceiverName(e.target.value)} maxLength={100} />
              <Input placeholder="Receiver phone" value={receiverPhone} onChange={(e) => setReceiverPhone(e.target.value)} maxLength={20} />
            </div>
          )}
        </Card>
      )}

      <Card className="p-4 mb-4">
        <Label className="text-sm font-medium">Total amount paid (must equal {grandTotal} RWF)</Label>
        <Input type="number" placeholder={String(grandTotal)} value={paid} onChange={(e) => setPaid(e.target.value === "" ? "" : Number(e.target.value))} className="mt-2" />
      </Card>

      <Button className="w-full" size="lg" onClick={submit} disabled={submitting}>
        <Send className="mr-2 h-4 w-4" /> Send Order via WhatsApp
      </Button>
    </VillageBuyerLayout>
  );
};

export default VillageCheckout;
