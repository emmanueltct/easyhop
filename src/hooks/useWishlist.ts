import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";

export function useWishlist() {
  const { user } = useAuth();
  const [wishlistIds, setWishlistIds] = useState<Set<string>>(new Set());

  const fetchWishlist = useCallback(async () => {
    if (!user) { setWishlistIds(new Set()); return; }
    const { data } = await supabase.from("wishlists").select("product_id").eq("user_id", user.id);
    setWishlistIds(new Set((data || []).map((w: any) => w.product_id)));
  }, [user]);

  useEffect(() => { fetchWishlist(); }, [fetchWishlist]);

  const toggleWishlist = async (productId: string) => {
    if (!user) { toast.error("Please sign in to save items"); return; }
    if (wishlistIds.has(productId)) {
      await supabase.from("wishlists").delete().eq("user_id", user.id).eq("product_id", productId);
      setWishlistIds(prev => { const n = new Set(prev); n.delete(productId); return n; });
      toast.success("Removed from wishlist");
    } else {
      await supabase.from("wishlists").insert({ user_id: user.id, product_id: productId });
      setWishlistIds(prev => new Set(prev).add(productId));
      toast.success("Added to wishlist");
    }
  };

  const isWishlisted = (productId: string) => wishlistIds.has(productId);

  return { toggleWishlist, isWishlisted, wishlistIds };
}
