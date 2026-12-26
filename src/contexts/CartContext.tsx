import { createContext, useContext, useState, useEffect, ReactNode, useCallback, useRef } from "react";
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
  addingVariationIds: string[];
  updatingCartItemIds: string[];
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
  const [addingVariationIds, setAddingVariationIds] = useState<string[]>([]);
  const [updatingCartItemIds, setUpdatingCartItemIds] = useState<string[]>([]);
  const addingVariationsRef = useRef(new Set<string>());
  const updatingCartItemsRef = useRef(new Set<string>());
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

    if (addingVariationsRef.current.has(params.variationId)) return;
    addingVariationsRef.current.add(params.variationId);
    setAddingVariationIds(Array.from(addingVariationsRef.current));
    try {
    const [status, marketLockResult, variationResult] = await Promise.all([
      getShopStatus(true),
      (supabase as any).from("cart_purchase_locks").select("message").eq("market_id", params.marketId).maybeSingle(),
      (supabase as any).from("product_variations").select("listing_id").eq("id", params.variationId).maybeSingle(),
    ]);
    if (!status.open) {
      toast.error("🚫 " + status.message, { duration: 5000 });
      return;
    }

    const qty = params.quantity || 1;

    const { data: marketLock, error: marketLockError } = marketLockResult;
    if (marketLockError) {
      toast.error("Could not verify whether this market is accepting cart items. Please try again.");
      return;
    }
    if (marketLock?.message) {
      toast.error(marketLock.message);
      return;
    }

    const { data: variation, error: variationError } = variationResult;
    if (variationError || !variation) {
      toast.error("Could not verify the product seller. Please try again.");
      return;
    }
    const { data: listing, error: listingError } = await (supabase as any).from("product_market_listings")
      .select("seller_id, market_id, product_id")
      .eq("id", variation.listing_id).maybeSingle();
    if (listingError || !listing || listing.market_id !== params.marketId || listing.product_id !== params.productId) {
      toast.error("Could not verify the product seller. Please try again.");
      return;
    }
    const { data: sellerLock, error: sellerLockError } = await (supabase as any).from("cart_purchase_locks")
      .select("message").eq("seller_id", listing.seller_id).maybeSingle();
    if (sellerLockError) {
      toast.error("Could not verify whether this seller is accepting cart items. Please try again.");
      return;
    }
    if (sellerLock?.message) {
      toast.error(sellerLock.message);
      return;
    }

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
      const nextQuantity = existing.quantity + qty;
      const { error } = await supabase.from("cart_items").update({ quantity: nextQuantity }).eq("id", existing.id);
      if (error) { toast.error(error.message || "Could not update cart item"); return; }
      setCart(current => current ? { ...current, items: current.items.map(item => item.id === existing.id ? { ...item, quantity: nextQuantity } : item) } : current);
    } else {
      const { data: insertedItem, error } = await supabase.from("cart_items").insert({
        cart_id: cartId, product_id: params.productId, product_name: params.productName,
        variation_id: params.variationId, quantity: qty, unit_price: params.unitPrice,
        unit: params.unit, unit_quantity: params.unitQuantity,
      }).select().single();
      if (error) { toast.error(error.message || "Could not add item to cart"); return; }
      setCart(current => ({
        id: cartId!, market_id: params.marketId, status: "active",
        items: [...(current?.id === cartId ? current.items : []), insertedItem as CartItem],
      }));
    }
    toast.success("Added to cart!");
    setIsOpen(true);
    } finally {
      addingVariationsRef.current.delete(params.variationId);
      setAddingVariationIds(Array.from(addingVariationsRef.current));
    }
  };

  const updateQuantity = async (itemId: string, quantity: number) => {
    if (quantity <= 0) return removeItem(itemId);
    if (updatingCartItemsRef.current.has(itemId)) return;
    const currentItem = cart?.items.find(item => item.id === itemId);
    if (!currentItem) {
      toast.error("Could not verify this cart item. Refresh the cart and try again.");
      return;
    }
    const previousQuantity = currentItem.quantity;
    updatingCartItemsRef.current.add(itemId);
    setUpdatingCartItemIds(Array.from(updatingCartItemsRef.current));
    setCart(current => current ? {
      ...current,
      items: current.items.map(item => item.id === itemId ? { ...item, quantity } : item),
    } : current);
    try {
    if (quantity > previousQuantity) {
      const { data: variation, error: variationError } = await (supabase as any).from("product_variations")
        .select("listing_id").eq("id", currentItem.variation_id).maybeSingle();
      if (variationError || !variation) {
        throw new Error("Could not verify the product seller. Please try again.");
      }
      const { data: listing, error: listingError } = await (supabase as any).from("product_market_listings")
        .select("seller_id, market_id, product_id")
        .eq("id", variation.listing_id).maybeSingle();
      if (listingError || !listing || listing.market_id !== cart?.market_id || listing.product_id !== currentItem.product_id) {
        throw new Error("Could not verify the product seller. Please try again.");
      }
      const [sellerLockResult, marketLockResult] = await Promise.all([
        (supabase as any).from("cart_purchase_locks").select("message").eq("seller_id", listing.seller_id).maybeSingle(),
        (supabase as any).from("cart_purchase_locks").select("message").eq("market_id", listing.market_id).maybeSingle(),
      ]);
      const { data: sellerLock, error: sellerLockError } = sellerLockResult;
      const { data: marketLock, error: marketLockError } = marketLockResult;
      if (sellerLockError || marketLockError) {
        throw new Error("Could not verify whether this seller or market is accepting cart items. Please try again.");
      }
      if (sellerLock?.message) {
        throw new Error(sellerLock.message);
      }
      if (marketLock?.message) {
        throw new Error(marketLock.message);
      }
    }
    const { error } = await supabase.from("cart_items").update({ quantity }).eq("id", itemId);
    if (error) throw error;
    } catch (error) {
      setCart(current => current ? {
        ...current,
        items: current.items.map(item => item.id === itemId ? { ...item, quantity: previousQuantity } : item),
      } : current);
      toast.error(error instanceof Error ? error.message : "Could not update cart item");
    } finally {
      updatingCartItemsRef.current.delete(itemId);
      setUpdatingCartItemIds(Array.from(updatingCartItemsRef.current));
    }
  };

  const updateNote = async (itemId: string, note: string) => {
    const trimmed = (note || "").slice(0, 300);
    await supabase.from("cart_items").update({ note: trimmed || null }).eq("id", itemId);
    await fetchCart();
  };



  const removeItem = async (itemId: string) => {
    if (!cart || updatingCartItemsRef.current.has(itemId)) return;
    const previousCart = cart;
    updatingCartItemsRef.current.add(itemId);
    setUpdatingCartItemIds(Array.from(updatingCartItemsRef.current));
    setCart(current => current ? { ...current, items: current.items.filter(item => item.id !== itemId) } : current);
    try {
      const { error } = await supabase.from("cart_items").delete().eq("id", itemId);
      if (error) throw error;
      if (previousCart.items.length <= 1) {
        const { error: cartError } = await supabase.from("carts").delete().eq("id", previousCart.id);
        if (cartError) {
          setCart({ ...previousCart, items: [] });
          toast.error(cartError.message || "Item removed, but the empty cart could not be closed.");
          return;
        }
        setCart(null);
      }
    } catch (error) {
      setCart(previousCart);
      toast.error(error instanceof Error ? error.message : "Could not remove cart item");
    } finally {
      updatingCartItemsRef.current.delete(itemId);
      setUpdatingCartItemIds(Array.from(updatingCartItemsRef.current));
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
    <CartContext.Provider value={{ cart, loading, addingVariationIds, updatingCartItemIds, itemCount, total, addToCart, updateQuantity, updateNote, removeItem, clearCart, isOpen, setIsOpen }}>
      {children}
    </CartContext.Provider>
  );
};
