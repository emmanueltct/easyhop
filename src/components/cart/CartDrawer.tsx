import { useState, useEffect } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useCart } from "@/contexts/CartContext";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { Minus, Plus, Trash2, ShoppingBag, CreditCard, CheckCircle2, Smartphone } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "sonner";

const CartDrawer = () => {
  const { cart, isOpen, setIsOpen, itemCount, total, updateQuantity, removeItem, clearCart } = useCart();
  const { user } = useAuth();

  const [fees, setFees] = useState({ client_fee_percent: 0, transport_fee_per_km: 0 });
  const [marketName, setMarketName] = useState("");

  useEffect(() => {
    supabase.from("platform_fees").select("client_fee_percent, transport_fee_per_km").limit(1).single().then(({ data }) => {
      if (data) setFees({ client_fee_percent: Number(data.client_fee_percent), transport_fee_per_km: data.transport_fee_per_km });
    });
  }, []);

  useEffect(() => {
    if (cart?.market_id) {
      supabase.from("markets").select("name").eq("id", cart.market_id).maybeSingle().then(({ data }) => {
        setMarketName(data?.name || cart.market_id);
      });
    }
  }, [cart?.market_id]);

  const serviceFee = Math.round(total * fees.client_fee_percent / 100);
  const estimatedTransport = fees.transport_fee_per_km * 5; // estimate 5km
  const grandTotal = total + serviceFee + estimatedTransport;

  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [paymentTxId, setPaymentTxId] = useState("");
  const [paymentAmount, setPaymentAmount] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [successOpen, setSuccessOpen] = useState(false);

  const handleCheckout = () => {
    if (!user) { toast.error("Please sign in to checkout"); return; }
    if (!cart || cart.items.length === 0) return;
    setCheckoutOpen(true);
    setPaymentTxId("");
    setPaymentAmount(total.toString());
  };

  const handleConfirmPayment = async () => {
    if (!paymentTxId.trim()) { toast.error("Please enter the transaction ID"); return; }
    if (!paymentAmount.trim() || isNaN(Number(paymentAmount))) { toast.error("Please enter a valid amount"); return; }
    if (!cart || !user) return;

    setSubmitting(true);
    try {
      // Create order with cart snapshot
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
        transport_fee: estimatedTransport,
      });

      if (error) { toast.error("Failed to create order"); setSubmitting(false); return; }

      // Send notification to buyer
      await supabase.from("notifications").insert({
        user_id: user.id,
        title: "Order Placed",
        message: `Your order of ${grandTotal.toLocaleString()} RWF from ${marketName || cart.market_id} has been placed successfully. Transaction ID: ${paymentTxId.trim()}`,
      });

      // Clear the cart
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
                {estimatedTransport > 0 && (
                  <div className="flex items-center justify-between text-sm text-muted-foreground">
                    <span>Transport (est. 5km)</span>
                    <span>{estimatedTransport.toLocaleString()} RWF</span>
                  </div>
                )}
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

      {/* Payment Instruction + Confirmation Dialog */}
      <Dialog open={checkoutOpen} onOpenChange={setCheckoutOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Smartphone className="h-5 w-5 text-primary" />
              Mobile Money Payment
            </DialogTitle>
            <DialogDescription>Complete your payment to place the order</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="rounded-xl border-2 border-dashed border-primary/30 bg-primary/5 p-4 text-center space-y-2">
              <p className="text-sm text-muted-foreground">Please send the payment to the following Mobile Money number:</p>
              <p className="text-2xl font-bold text-foreground tracking-wider">0788696436</p>
              <p className="text-sm font-medium text-foreground">MUNEZERO Emmanuel</p>
              <p className="text-lg font-bold text-primary">{total.toLocaleString()} RWF</p>
            </div>
            <p className="text-sm text-muted-foreground text-center">
              After completing the payment, please confirm your payment below so we can begin shopping for your ordered products.
            </p>
            <div>
              <label className="text-sm font-medium text-foreground">Payment Transaction ID</label>
              <Input value={paymentTxId} onChange={e => setPaymentTxId(e.target.value)} placeholder="Enter MoMo transaction ID..." className="mt-1" />
            </div>
            <div>
              <label className="text-sm font-medium text-foreground">Amount Paid (RWF)</label>
              <Input value={paymentAmount} onChange={e => setPaymentAmount(e.target.value)} type="number" placeholder="Amount..." className="mt-1" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCheckoutOpen(false)}>Cancel</Button>
            <Button onClick={handleConfirmPayment} disabled={submitting || !paymentTxId.trim()}>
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
