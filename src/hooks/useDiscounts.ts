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
    
    if (discount.discount_type === "percentage") {
      discountPercent = discount.discount_value;
      finalPrice = Math.round(originalPrice * (1 - discount.discount_value / 100));
    } else {
      finalPrice = Math.max(0, originalPrice - discount.discount_value);
      discountPercent = Math.round((discount.discount_value / originalPrice) * 100);
    }
    
    return { finalPrice, hasDiscount: true, discountPercent, originalPrice };
  };

  return { discounts, getDiscountedPrice };
}
