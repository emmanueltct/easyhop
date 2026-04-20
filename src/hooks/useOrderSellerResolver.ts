import { supabase } from "@/integrations/supabase/client";

export interface SellerInfo {
  full_name: string;
  phone: string;
  email: string;
}

/**
 * Resolves seller profiles for an order by looking up product_market_listings
 * using product_id from cart_snapshot + market_id from the order.
 * Falls back to order_item_statuses.seller_id if available.
 */
export async function resolveOrderSellers(
  order: { id: string; market_id: string; cart_snapshot: any[] },
  itemStatuses: any[]
): Promise<Record<string, SellerInfo>> {
  const cartItems = Array.isArray(order.cart_snapshot) ? order.cart_snapshot : [];
  const snapItems = Array.isArray((order as any)?.commission_snapshot?.items)
    ? (order as any).commission_snapshot.items
    : [];

  // Collect product_ids from cart
  const productIds = [...new Set(cartItems.map((ci: any) => ci.product_id).filter(Boolean))];

  // Collect seller_ids already embedded in snapshots
  const cartSellerIds = cartItems.map((ci: any) => ci.seller_id).filter(Boolean);
  const snapSellerIds = snapItems.map((si: any) => si.seller_id).filter(Boolean);

  // Also collect any seller_ids from order_item_statuses
  const oisSellerIds = [...new Set(itemStatuses.map((is: any) => is.seller_id).filter(Boolean))];

  // Look up sellers via product_market_listings for this market
  let listingSellerMap: Record<string, string> = {}; // product_id -> seller_id
  if (productIds.length > 0) {
    const { data: listings } = await supabase
      .from("product_market_listings")
      .select("product_id, seller_id")
      .in("product_id", productIds)
      .eq("market_id", order.market_id);

    (listings || []).forEach((l: any) => {
      listingSellerMap[l.product_id] = l.seller_id;
    });
  }

  // Gather all unique seller_ids (from listings + cart + commission snapshot + item statuses)
  const allSellerIds = [...new Set([
    ...Object.values(listingSellerMap),
    ...cartSellerIds,
    ...snapSellerIds,
    ...oisSellerIds,
  ])].filter(Boolean);

  if (allSellerIds.length === 0) return {};

  const { data: profiles } = await supabase
    .from("profiles")
    .select("user_id, full_name, phone, email")
    .in("user_id", allSellerIds);

  const result: Record<string, SellerInfo> = {};
  (profiles || []).forEach((p: any) => {
    result[p.user_id] = {
      full_name: p.full_name || "Unknown",
      phone: p.phone || "",
      email: p.email || "",
    };
  });

  return result;
}

/**
 * For a given cart item, resolve the seller_id using multiple sources:
 * 1. cart_snapshot seller_id
 * 2. commission_snapshot seller_id
 * 3. product_market_listings (via product_id + market_id)
 * 4. order_item_statuses seller_id
 */
export function resolveSellerId(
  cartItem: any,
  snapItem: any,
  itemStatuses: any[],
  marketId: string,
  listingSellerMap: Record<string, string>
): string {
  return (
    cartItem.seller_id ||
    snapItem?.seller_id ||
    listingSellerMap[cartItem.product_id] ||
    itemStatuses.find((is: any) => is.product_name === cartItem.product_name)?.seller_id ||
    "unknown"
  );
}
