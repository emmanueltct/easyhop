import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface Discount {
  id: string;
  listing_id: string;
  discount_type: "percentage" | "fixed";
  discount_value: number;
  active: boolean;
}

export function useDiscounts() {
  const [discounts, setDiscounts] = useState<Map<string, Discount>>(new Map());

  useEffect(() => {
    const fetch = async () => {
      const { data } = await supabase
        .from("product_discounts")
        .select("*")
        .eq("active", true);
      const map = new Map<string, Discount>();
      (data || []).forEach((d: any) => {
        // Check if not expired
        if (d.expires_at && new Date(d.expires_at) < new Date()) return;
        map.set(d.listing_id, d);
      });
      setDiscounts(map);
    };
    fetch();
  }, []);

  const getDiscountedPrice = (listingId: string, originalPrice: number) => {
    const discount = discounts.get(listingId);
    if (!discount) return { finalPrice: originalPrice, hasDiscount: false, discountPercent: 0, originalPrice };

    let finalPrice: number;
    let discountPercent: number;
    const safeValue = Math.max(0, Number(discount.discount_value) || 0);

    if (discount.discount_type === "percentage") {
      // Clamp percentage between 0 and 100 to prevent inverted/exceeding pricing
      const pct = Math.min(100, safeValue);
      discountPercent = pct;
      finalPrice = Math.round(originalPrice * (1 - pct / 100));
    } else {
      finalPrice = Math.max(0, originalPrice - safeValue);
      discountPercent = originalPrice > 0 ? Math.round((safeValue / originalPrice) * 100) : 0;
    }

    // Safety: discounted price must never exceed original
    finalPrice = Math.min(finalPrice, originalPrice);

    // No actual reduction → treat as no discount
    if (finalPrice >= originalPrice) {
      return { finalPrice: originalPrice, hasDiscount: false, discountPercent: 0, originalPrice };
    }

    return { finalPrice, hasDiscount: true, discountPercent, originalPrice };
  };

  return { discounts, getDiscountedPrice };
}
