import { useState, useEffect } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useCart } from "@/contexts/CartContext";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { Minus, Plus, Trash2, ShoppingBag, CreditCard, CheckCircle2, Smartphone, MapPin, Navigation } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "sonner";

function haversineDistance(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

const CartDrawer = () => {
  const { cart, isOpen, setIsOpen, itemCount, total, updateQuantity, removeItem, clearCart } = useCart();
  const { user } = useAuth();

  const [fees, setFees] = useState({ client_fee_percent: 0, transport_fee_per_km: 0 });
  const [marketName, setMarketName] = useState("");
  const [marketLat, setMarketLat] = useState(0);
  const [marketLng, setMarketLng] = useState(0);

  // Delivery address state
  const [deliveryMode, setDeliveryMode] = useState<"current" | "manual">("current");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [deliveryLat, setDeliveryLat] = useState<number | null>(null);
  const [deliveryLng, setDeliveryLng] = useState<number | null>(null);
  const [gettingLocation, setGettingLocation] = useState(false);
  const [distanceKm, setDistanceKm] = useState(0);

  useEffect(() => {
    supabase.from("platform_fees").select("client_fee_percent, transport_fee_per_km").limit(1).single().then(({ data }) => {
      if (data) setFees({ client_fee_percent: Number(data.client_fee_percent), transport_fee_per_km: data.transport_fee_per_km });
    });
  }, []);

  useEffect(() => {
    if (cart?.market_id) {
      supabase.from("markets").select("name, lat, lng").eq("id", cart.market_id).maybeSingle().then(({ data }) => {
        setMarketName(data?.name || cart.market_id);
        setMarketLat(Number(data?.lat) || 0);
        setMarketLng(Number(data?.lng) || 0);
      });
    }
  }, [cart?.market_id]);

  // Calculate distance when delivery location changes
  useEffect(() => {
    if (deliveryLat && deliveryLng && marketLat && marketLng) {
      const d = haversineDistance(marketLat, marketLng, deliveryLat, deliveryLng);
      setDistanceKm(Math.round(d * 10) / 10);
    } else {
      setDistanceKm(0);
    }
  }, [deliveryLat, deliveryLng, marketLat, marketLng]);

  const serviceFee = Math.round(total * fees.client_fee_percent / 100);
  const transportFee = Math.round(distanceKm * fees.transport_fee_per_km);
  const grandTotal = total + serviceFee + transportFee;

  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [paymentTxId, setPaymentTxId] = useState("");
  const [paymentAmount, setPaymentAmount] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [successOpen, setSuccessOpen] = useState(false);

  const getCurrentLocation = async () => {
    setGettingLocation(true);
    try {
      const pos = await new Promise<GeolocationPosition>((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true })
      );
      setDeliveryLat(pos.coords.latitude);
      setDeliveryLng(pos.coords.longitude);
      // Reverse geocode
      const res = await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${pos.coords.latitude}&lon=${pos.coords.longitude}&format=json`);
      const data = await res.json();
      setDeliveryAddress(data.display_name || `${pos.coords.latitude}, ${pos.coords.longitude}`);
    } catch {
      toast.error("Could not get your location. Please enter it manually.");
      setDeliveryMode("manual");
    }
    setGettingLocation(false);
  };

  const handleCheckout = () => {
    if (!user) { toast.error("Please sign in to checkout"); return; }
    if (!cart || cart.items.length === 0) return;
    // Reset delivery state
    setDeliveryMode("current");
    setDeliveryAddress("");
    setDeliveryLat(null);
    setDeliveryLng(null);
    setCheckoutOpen(true);
    setPaymentTxId("");
    setPaymentAmount("");
  };

  const handleConfirmPayment = async () => {
    if (!deliveryAddress.trim()) { toast.error("Please set your delivery address"); return; }
    if (!paymentTxId.trim()) { toast.error("Please enter the transaction ID"); return; }
    if (!paymentAmount.trim() || isNaN(Number(paymentAmount))) { toast.error("Please enter a valid amount"); return; }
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
      }));

      const { error } = await supabase.from("orders").insert({
        user_id: user.id,
        market_id: cart.market_id,
        status: "payment_confirmed",
        total: grandTotal,
        payment_tx_id: paymentTxId.trim(),
        payment_amount: Number(paymentAmount),
        cart_snapshot: snapshot,
        platform_fee: serviceFee,
        transport_fee: transportFee,
        delivery_address: deliveryAddress,
        delivery_lat: deliveryLat,
        delivery_lng: deliveryLng,
        delivery_distance_km: distanceKm,
      });

      if (error) { toast.error("Failed to create order"); setSubmitting(false); return; }

      await supabase.from("notifications").insert({
        user_id: user.id,
        title: "Order Placed",
        message: `Your order of ${grandTotal.toLocaleString()} RWF from ${marketName} has been placed. Delivery to: ${deliveryAddress.slice(0, 60)}...`,
      });

      await clearCart();
      setCheckoutOpen(false);
      setSuccessOpen(true);
    } catch {
      toast.error("Something went wrong");
    }
    setSubmitting(false);
  };

  return (
    <>
      <Sheet open={isOpen} onOpenChange={setIsOpen}>
        <SheetContent className="flex w-full flex-col sm:max-w-md">
          <SheetHeader className="border-b pb-4">
            <SheetTitle className="flex items-center gap-2 text-foreground">
              <ShoppingBag className="h-5 w-5 text-primary" />
              Your Cart ({itemCount})
            </SheetTitle>
            {marketName && (
              <p className="text-xs text-muted-foreground">Shopping from {marketName}</p>
            )}
          </SheetHeader>

          {!cart || cart.items.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-4 text-muted-foreground">
              <ShoppingBag className="h-16 w-16 opacity-30" />
              <p className="text-lg font-medium">Your cart is empty</p>
              <p className="text-sm">Add items from any market to get started</p>
            </div>
          ) : (
            <>
              <div className="flex-1 overflow-y-auto py-4 space-y-3">
                <AnimatePresence>
                  {cart.items.map(item => (
                    <motion.div
                      key={item.id}
                      layout
                      initial={{ opacity: 0, x: 20 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -20 }}
                      className="rounded-xl border bg-card p-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex-1">
                          <h4 className="font-semibold text-card-foreground">{item.product_name}</h4>
                          <p className="text-xs text-muted-foreground">
                            {item.unit_quantity} {item.unit} × {item.unit_price.toLocaleString()} RWF
                          </p>
                        </div>
                        <button onClick={() => removeItem(item.id)} className="text-muted-foreground hover:text-destructive transition-colors">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="mt-3 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => updateQuantity(item.id, item.quantity - 1)}
                            className="flex h-7 w-7 items-center justify-center rounded-lg border bg-background text-foreground hover:bg-muted"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="w-6 text-center text-sm font-bold text-foreground">{item.quantity}</span>
                          <button
                            onClick={() => updateQuantity(item.id, item.quantity + 1)}
                            className="flex h-7 w-7 items-center justify-center rounded-lg border bg-background text-foreground hover:bg-muted"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                        <span className="font-bold text-foreground">
                          {(item.unit_price * item.quantity).toLocaleString()} RWF
                        </span>
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>

              <div className="border-t pt-4 space-y-3">
                <div className="flex items-center justify-between text-sm text-muted-foreground">
                  <span>Subtotal</span>
                  <span>{total.toLocaleString()} RWF</span>
                </div>
                {serviceFee > 0 && (
                  <div className="flex items-center justify-between text-sm text-muted-foreground">
                    <span>Service Fee ({fees.client_fee_percent}%)</span>
                    <span>{serviceFee.toLocaleString()} RWF</span>
                  </div>
                )}
                <div className="flex items-center justify-between text-sm text-muted-foreground">
                  <span>Transport ({distanceKm > 0 ? `${distanceKm}km` : "set address"})</span>
                  <span>{transportFee.toLocaleString()} RWF</span>
                </div>
                <div className="flex items-center justify-between border-t pt-2">
                  <span className="text-lg font-bold text-foreground">Total</span>
                  <span className="text-xl font-extrabold text-primary">{grandTotal.toLocaleString()} RWF</span>
                </div>
                <Button className="w-full rounded-xl" size="lg" onClick={handleCheckout}>
                  <CreditCard className="mr-2 h-5 w-5" /> Proceed to Checkout
                </Button>
                <Button variant="outline" className="w-full rounded-xl" size="sm" onClick={clearCart}>
                  Clear Cart
                </Button>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      {/* Checkout Dialog with delivery address + payment */}
      <Dialog open={checkoutOpen} onOpenChange={setCheckoutOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Smartphone className="h-5 w-5 text-primary" />
              Checkout
            </DialogTitle>
            <DialogDescription>Set delivery address and confirm payment</DialogDescription>
          </DialogHeader>
          <div className="space-y-5">
            {/* Order Summary */}
            <div className="rounded-xl border bg-muted/30 p-4 space-y-2">
              <h4 className="font-semibold text-foreground text-sm">Order Summary</h4>
              {cart?.items.map(item => (
                <div key={item.id} className="flex justify-between text-sm">
                  <span className="text-foreground">{item.product_name} × {item.quantity}</span>
                  <span className="font-medium">{(item.unit_price * item.quantity).toLocaleString()} RWF</span>
                </div>
              ))}
              <div className="border-t pt-2 mt-2 space-y-1 text-sm">
                <div className="flex justify-between text-muted-foreground"><span>Subtotal</span><span>{total.toLocaleString()} RWF</span></div>
                <div className="flex justify-between text-muted-foreground"><span>Service Fee ({fees.client_fee_percent}%)</span><span>{serviceFee.toLocaleString()} RWF</span></div>
                <div className="flex justify-between text-muted-foreground"><span>Transport ({distanceKm > 0 ? `${distanceKm}km` : "—"})</span><span>{transportFee.toLocaleString()} RWF</span></div>
                <div className="flex justify-between font-bold text-foreground border-t pt-1"><span>Total to Pay</span><span className="text-primary">{grandTotal.toLocaleString()} RWF</span></div>
              </div>
            </div>

            {/* Delivery Address */}
            <div className="space-y-3">
              <h4 className="font-semibold text-foreground text-sm flex items-center gap-2">
                <MapPin className="h-4 w-4 text-primary" /> Delivery Address
              </h4>
              <RadioGroup value={deliveryMode} onValueChange={(v: "current" | "manual") => {
                setDeliveryMode(v);
                setDeliveryAddress("");
                setDeliveryLat(null);
                setDeliveryLng(null);
              }}>
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="current" id="loc-current" />
                  <Label htmlFor="loc-current" className="text-sm">Deliver to my current location</Label>
                </div>
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="manual" id="loc-manual" />
                  <Label htmlFor="loc-manual" className="text-sm">Deliver to a different location</Label>
                </div>
              </RadioGroup>

              {deliveryMode === "current" && (
                <div>
                  {deliveryAddress ? (
                    <div className="rounded-lg border bg-primary/5 p-3 text-sm text-foreground">
                      <Navigation className="inline h-3 w-3 mr-1 text-primary" />
                      {deliveryAddress}
                    </div>
                  ) : (
                    <Button variant="outline" size="sm" onClick={getCurrentLocation} disabled={gettingLocation} className="w-full">
                      {gettingLocation ? (
                        <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent mr-2" />
                      ) : (
                        <Navigation className="h-4 w-4 mr-2" />
                      )}
                      Get My Current Location
                    </Button>
                  )}
                </div>
              )}

              {deliveryMode === "manual" && (
                <div>
                  <Label className="text-xs">Full delivery address</Label>
                  <Input
                    value={deliveryAddress}
                    onChange={e => setDeliveryAddress(e.target.value)}
                    placeholder="Enter street, neighborhood, city..."
                    className="mt-1"
                  />
                  <p className="text-xs text-muted-foreground mt-1">Transport fee will be estimated at 5km for manual addresses</p>
                </div>
              )}
            </div>

            {/* Payment */}
            <div className="rounded-xl border-2 border-dashed border-primary/30 bg-primary/5 p-4 text-center space-y-2">
              <p className="text-sm text-muted-foreground">Send payment to Mobile Money:</p>
              <p className="text-2xl font-bold text-foreground tracking-wider">0788696436</p>
              <p className="text-sm font-medium text-foreground">MUNEZERO Emmanuel</p>
              <p className="text-lg font-bold text-primary">{grandTotal.toLocaleString()} RWF</p>
            </div>
            <div>
              <Label className="text-sm font-medium text-foreground">Payment Transaction ID</Label>
              <Input value={paymentTxId} onChange={e => setPaymentTxId(e.target.value)} placeholder="Enter MoMo transaction ID..." className="mt-1" />
            </div>
            <div>
              <Label className="text-sm font-medium text-foreground">Amount Paid (RWF)</Label>
              <Input value={paymentAmount} onChange={e => setPaymentAmount(e.target.value)} type="number" placeholder="Amount..." className="mt-1" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCheckoutOpen(false)}>Cancel</Button>
            <Button onClick={() => {
              // For manual mode without GPS, estimate 5km
              if (deliveryMode === "manual" && !deliveryLat) {
                setDeliveryLat(marketLat + 0.045);
                setDeliveryLng(marketLng + 0.045);
              }
              handleConfirmPayment();
            }} disabled={submitting || !paymentTxId.trim() || !deliveryAddress.trim()}>
              {submitting ? (
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary-foreground border-t-transparent mr-2" />
              ) : (
                <CheckCircle2 className="mr-2 h-4 w-4" />
              )}
              Confirm Payment
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Success Dialog */}
      <Dialog open={successOpen} onOpenChange={setSuccessOpen}>
        <DialogContent className="max-w-sm text-center">
          <div className="flex flex-col items-center gap-4 py-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/10">
              <CheckCircle2 className="h-8 w-8 text-primary" />
            </div>
            <h3 className="text-xl font-bold text-foreground">Order Placed!</h3>
            <p className="text-sm text-muted-foreground">
              Your payment has been confirmed and your order has been placed. We'll start shopping for your items soon!
            </p>
            <Button className="w-full rounded-xl" onClick={() => setSuccessOpen(false)}>Done</Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default CartDrawer;
