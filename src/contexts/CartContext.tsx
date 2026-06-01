import { createContext, useContext, useState, useEffect, ReactNode, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { getShopStatus } from "@/lib/shop-status";

export interface CartItem {
  id: string;
  cart_id: string;
  product_id: string;
  product_name: string;
  variation_id: string;
  quantity: number;
  unit_price: number;
  unit: string;
  unit_quantity: number;
  note?: string | null;
}

interface Cart {
  id: string;
  market_id: string;
  status: string;
  items: CartItem[];
}

interface CartContextType {
  cart: Cart | null;
  loading: boolean;
  itemCount: number;
  total: number;
  addToCart: (params: {
    productId: string;
    productName: string;
    variationId: string;
    marketId: string;
    unitPrice: number;
    unit: string;
    unitQuantity: number;
    quantity?: number;
  }) => Promise<void>;
  updateQuantity: (itemId: string, quantity: number) => Promise<void>;
  updateNote: (itemId: string, note: string) => Promise<void>;
  removeItem: (itemId: string) => Promise<void>;
  clearCart: () => Promise<void>;
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export const useCart = () => {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used within CartProvider");
  return ctx;
};

export const CartProvider = ({ children }: { children: ReactNode }) => {
  const { user } = useAuth();
  const [cart, setCart] = useState<Cart | null>(null);
  const [loading, setLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);

  const fetchCart = useCallback(async () => {
    if (!user) { setCart(null); return; }
    setLoading(true);
    const { data: carts } = await supabase
      .from("carts")
      .select("*")
      .eq("user_id", user.id)
      .eq("status", "active")
      .limit(1);

    if (carts && carts.length > 0) {
      const c = carts[0];
      const { data: items } = await supabase
        .from("cart_items")
        .select("*")
        .eq("cart_id", c.id);
      setCart({ id: c.id, market_id: c.market_id, status: c.status, items: items || [] });
    } else {
      setCart(null);
    }
    setLoading(false);
  }, [user]);

  useEffect(() => { fetchCart(); }, [fetchCart]);

  const itemCount = cart?.items.reduce((sum, i) => sum + i.quantity, 0) || 0;
  const total = cart?.items.reduce((sum, i) => sum + i.unit_price * i.quantity, 0) || 0;

  const addToCart = async (params: {
    productId: string; productName: string; variationId: string;
    marketId: string; unitPrice: number; unit: string; unitQuantity: number; quantity?: number;
  }) => {
    if (!user) {
      toast.error("⚠️ Sign in required to add items to cart", {
        description: "Redirecting you to the login page…",
        duration: 4000,
        style: {
          background: "hsl(var(--destructive))",
          color: "hsl(var(--destructive-foreground))",
          border: "1px solid hsl(var(--destructive))",
        },
      });
      const returnTo = window.location.pathname + window.location.search;
      setTimeout(() => {
        window.location.href = `/login?returnTo=${encodeURIComponent(returnTo)}`;
      }, 1200);
      return;
    }

    // Block adds when shop is closed (working hours / emergency)
    const status = await getShopStatus(true);
    if (!status.open) {
      toast.error("🚫 " + status.message, { duration: 5000 });
      return;
    }

    const qty = params.quantity || 1;

    // If cart exists but different market, warn
    if (cart && cart.market_id !== params.marketId) {
      toast.error("Your cart has items from a different market. Clear cart first.");
      return;
    }

    let cartId = cart?.id;
    if (!cartId) {
      const { data, error } = await supabase.from("carts").insert({
        user_id: user.id, market_id: params.marketId, status: "active",
      }).select().single();
      if (error || !data) { toast.error("Failed to create cart"); return; }
      cartId = data.id;
    }

    // Check if same variation already in cart
    const existing = cart?.items.find(i => i.variation_id === params.variationId && i.product_id === params.productId);
    if (existing) {
      await supabase.from("cart_items").update({ quantity: existing.quantity + qty }).eq("id", existing.id);
    } else {
      await supabase.from("cart_items").insert({
        cart_id: cartId, product_id: params.productId, product_name: params.productName,
        variation_id: params.variationId, quantity: qty, unit_price: params.unitPrice,
        unit: params.unit, unit_quantity: params.unitQuantity,
      });
    }
    toast.success("Added to cart!");
    setIsOpen(true);
    await fetchCart();
  };

  const updateQuantity = async (itemId: string, quantity: number) => {
    if (quantity <= 0) return removeItem(itemId);
    await supabase.from("cart_items").update({ quantity }).eq("id", itemId);
    await fetchCart();
  };

  const updateNote = async (itemId: string, note: string) => {
    const trimmed = (note || "").slice(0, 300);
    await supabase.from("cart_items").update({ note: trimmed || null }).eq("id", itemId);
    await fetchCart();
  };



  const removeItem = async (itemId: string) => {
    await supabase.from("cart_items").delete().eq("id", itemId);
    await fetchCart();
    // If no items left, delete cart
    if (cart && cart.items.length <= 1) {
      await supabase.from("carts").delete().eq("id", cart.id);
      setCart(null);
    }
  };

  const clearCart = async () => {
    if (!cart) return;
    await supabase.from("cart_items").delete().eq("cart_id", cart.id);
    await supabase.from("carts").delete().eq("id", cart.id);
    setCart(null);
    toast.success("Cart cleared");
  };

  return (
    <CartContext.Provider value={{ cart, loading, itemCount, total, addToCart, updateQuantity, updateNote, removeItem, clearCart, isOpen, setIsOpen }}>
      {children}
    </CartContext.Provider>
  );
};
