import { useNavigate } from "react-router-dom";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Minus, Plus, X, ShoppingBasket, Trash2 } from "lucide-react";
import { useVillageCart } from "@/contexts/VillageCartContext";

interface VillageCartSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAddMore?: () => void;
}

/**
 * Mobile-first cart sheet styled like Glovo/Yango "Your cart".
 * - Big title, "N items" + "Add more" outline pill
 * - Item rows: image + name + stepper on left, price on right
 * - Footer: estimated total, agreement text, primary green "Place order"
 */
const VillageCartSheet = ({ open, onOpenChange, onAddMore }: VillageCartSheetProps) => {
  const navigate = useNavigate();
  const cart = useVillageCart();

  const itemCount = cart.items.reduce((s, i) => s + (i.quantity > 0 ? 1 : 0), 0);
  const estimatedTotal = cart.items.reduce((s, i) => s + i.quantity * i.unit_price, 0);

  const setQty = (idx: number, qty: number) => {
    if (qty <= 0) {
      cart.removeItem(idx);
    } else {
      cart.setQuantity(idx, qty);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="h-[94dvh] p-0 rounded-t-3xl flex flex-col gap-0 sm:h-[88vh] sm:max-w-lg sm:left-1/2 sm:-translate-x-1/2"
      >
        {/* Drag handle */}
        <div className="flex justify-center pt-3 pb-1">
          <div className="h-1.5 w-10 rounded-full bg-muted" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-4 pb-3">
          <button
            onClick={() => onOpenChange(false)}
            aria-label="Close cart"
            className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-muted"
          >
            <X className="h-5 w-5" />
          </button>
          <h2 className="text-lg font-bold text-foreground">Your cart</h2>
          <div className="w-9" />
        </div>

        {/* Items meta + Add more */}
        <div className="flex items-center justify-between px-4 pb-2">
          <span className="text-base font-bold text-foreground">{itemCount} items</span>
          <Button
            variant="outline"
            size="sm"
            className="rounded-full border-primary text-primary hover:bg-primary/10 hover:text-primary px-5"
            onClick={() => {
              onOpenChange(false);
              onAddMore?.();
            }}
          >
            Add more
          </Button>
        </div>

        {/* Items list */}
        <div className="min-h-0 flex-1 touch-pan-y overflow-y-auto overscroll-contain px-4 pt-2">
          {cart.items.length === 0 ? (
            <div className="flex flex-col items-center justify-center text-muted-foreground gap-3 py-16">
              <ShoppingBasket className="h-14 w-14 opacity-40" />
              <p className="text-sm">Your cart is empty</p>
            </div>
          ) : (
            <ul className="space-y-5">
              {cart.items.map((it, idx) => (
                <li key={idx} className="flex items-start gap-3">
                  {/* Image */}
                  <div className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl bg-muted">
                    {it.image_url ? (
                      <img
                        src={it.image_url}
                        alt={it.product_name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-2xl">🛒</div>
                    )}
                  </div>

                  {/* Name + stepper */}
                  <div className="flex flex-1 flex-col gap-2 min-w-0">
                    <p className="text-base font-medium text-foreground line-clamp-2 leading-tight">
                      {it.product_name}
                    </p>
                    <div className="flex items-center gap-3">
                      <button
                        onClick={() => setQty(idx, it.quantity - 1)}
                        aria-label="Decrease quantity"
                        className="flex h-9 w-9 items-center justify-center rounded-xl bg-muted text-foreground hover:bg-muted/70"
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <span className="min-w-[1.5rem] text-center text-base font-semibold">
                        {it.quantity}
                      </span>
                      <button
                        onClick={() => setQty(idx, it.quantity + 1)}
                        aria-label="Increase quantity"
                        className="flex h-9 w-9 items-center justify-center rounded-xl bg-muted text-foreground hover:bg-muted/70"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Price + delete */}
                  <div className="shrink-0 flex flex-col items-end gap-2">
                    <p className="text-base font-semibold text-foreground whitespace-nowrap">
                      RWF {(it.quantity * it.unit_price).toLocaleString()}
                    </p>
                    <button
                      onClick={() => cart.removeItem(idx)}
                      aria-label="Remove item"
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Footer */}
        {cart.items.length > 0 && (
          <div className="shrink-0 border-t bg-background px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] space-y-3 sm:pt-4 sm:pb-5">
            <div className="flex items-center justify-between">
              <span className="text-base font-bold text-foreground">Estimated total</span>
              <span className="text-base font-bold text-foreground">
                RWF {estimatedTotal.toLocaleString()}
              </span>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              By continuing, you agree to share your cart, profile name and phone number with the
              business so it can confirm your order and total price, including any tax, fees and
              discounts
            </p>
            <Button
              size="lg"
              className="w-full h-12 rounded-full text-base font-semibold"
              onClick={() => {
                onOpenChange(false);
                navigate("/village/checkout");
              }}
            >
              Place order
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="w-full text-xs h-8"
              onClick={() => {
                if (confirm("Clear all items from your cart?")) cart.clear();
              }}
            >
              Clear cart
            </Button>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
};

export default VillageCartSheet;
