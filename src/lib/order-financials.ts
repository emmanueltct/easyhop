import { buildRefundCompositeKey, normalizeRefundItems } from "@/lib/refund-utils";

export interface NormalizedOrderItem {
  productId?: string;
  productName?: string;
  variationId?: string;
  vendorProductId?: string | null;
  quantity: number;
  unit?: string;
  unitQuantity?: number;
  sellerId?: string | null;
  sellerPrice: number;
  sellerLineTotal: number;
  buyerPrice: number;
  buyerLineTotal: number;
  commission: number;
  commissionTotal: number;
  buyerCommission: number;
  buyerCommissionTotal: number;
  sellerCommission: number;
  sellerCommissionTotal: number;
  isRefunded: boolean;
  refundAmt: number;
  /** Seller's actual take-home per item line, after subtracting any commission share they pay (seller/shared/embedded modes). */
  sellerNetEarning: number;
  /** Commission mode used for this item (from snapshot). Useful for downstream reports. */
  commissionMode: string;
}

/** Build composite key combining seller_id + variation_id + product_name to differentiate same product from different sellers */
function getRefundKey(item: any) {
  return buildRefundCompositeKey(item);
}

function getItemMatchKeys(item: any) {
  const id = item?.id || item?.order_item_status_id || "";
  const vendorProduct = item?.vendorProductId || item?.vendor_product_id || "";
  const seller = item?.sellerId || item?.seller_id || "";
  const variation = item?.variationId || item?.variation_id || "";
  const product = item?.productId || item?.product_id || "";
  const name = item?.productName || item?.product_name || "";
  const unit = item?.unit || "";
  const price = item?.buyerPrice || item?.buyer_price || item?.unit_price || "";
  const qty = item?.quantity || "";
  return [
    buildRefundCompositeKey(item),
    id ? `line:${id}` : "",
    vendorProduct ? `vendor-product:${vendorProduct}` : "",
    variation ? `variation:${seller}|${variation}` : "",
    product && (unit || price) ? `package:${seller}|${product}|${name}|${unit}|${price}|${qty}` : "",
    name && (unit || price) ? `name-package:${seller}|${name}|${unit}|${price}|${qty}` : "",
  ].filter(Boolean);
}

export function getOrderSnapshotItems(order: any): NormalizedOrderItem[] {
  const cartItems = Array.isArray(order?.cart_snapshot) ? order.cart_snapshot : [];
  const snapshotItems = Array.isArray(order?.commission_snapshot?.items) ? order.commission_snapshot.items : [];
  const commissionMode = order?.commission_snapshot?.commission_mode;

  return cartItems.map((cartItem: any, index: number) => {
    const snapshotItem = snapshotItems[index] || {};
    const quantity = Number(cartItem.quantity ?? snapshotItem.quantity ?? 1);
    const cartBuyerPrice = Number(cartItem.unit_price ?? 0);

    let sellerPrice = Number(snapshotItem.seller_price ?? cartBuyerPrice ?? 0);
    let sellerLineTotal = Number(snapshotItem.seller_line_total ?? sellerPrice * quantity);
    let buyerPrice = Number(snapshotItem.buyer_price ?? cartBuyerPrice ?? sellerPrice);
    let buyerLineTotal = Number(snapshotItem.buyer_line_total ?? buyerPrice * quantity);
    let commissionTotal = Number(snapshotItem.commission_total ?? Math.max(0, buyerLineTotal - sellerLineTotal));
    let buyerCommissionTotal = Number(snapshotItem.buyer_commission_total ?? Math.max(0, buyerLineTotal - sellerLineTotal));
    let sellerCommissionTotal = Number(snapshotItem.seller_commission_total ?? 0);

    if (commissionMode === "embedded") {
      buyerPrice = cartBuyerPrice || Number(snapshotItem.buyer_price ?? snapshotItem.seller_price ?? 0);
      buyerLineTotal = buyerPrice * quantity;
      commissionTotal = Number(snapshotItem.commission_total ?? snapshotItem.buyer_commission_total ?? 0);
      buyerCommissionTotal = Number(snapshotItem.buyer_commission_total ?? commissionTotal);
      sellerCommissionTotal = Number(snapshotItem.seller_commission_total ?? 0);
      sellerLineTotal = Math.max(0, buyerLineTotal - buyerCommissionTotal);
      sellerPrice = quantity > 0 ? Math.round(sellerLineTotal / quantity) : sellerLineTotal;
    }

    // Seller's net take-home for this line, mode-aware:
    // - embedded: snapshot already deducts commission from seller_line_total
    // - buyer:    seller keeps full sellerLineTotal (buyer pays commission separately)
    // - seller:   seller pays full commission -> deduct sellerCommissionTotal (or full commissionTotal if seller share = 100%)
    // - shared:   seller pays only their share -> deduct sellerCommissionTotal
    const modeKey = String(commissionMode || "buyer").toLowerCase();
    let sellerNetEarning = sellerLineTotal;
    if (modeKey === "seller") {
      // seller bears the commission. Prefer sellerCommissionTotal, else fall back to total commission
      const sellerOwed = sellerCommissionTotal > 0 ? sellerCommissionTotal : commissionTotal;
      sellerNetEarning = Math.max(0, sellerLineTotal - sellerOwed);
    } else if (modeKey === "shared") {
      sellerNetEarning = Math.max(0, sellerLineTotal - sellerCommissionTotal);
    }
    // embedded: sellerLineTotal is already net (computed above) — leave as-is
    // buyer: sellerLineTotal is net — leave as-is

    return {
      productId: cartItem.product_id,
      productName: cartItem.product_name,
      variationId: cartItem.variation_id,
      vendorProductId: cartItem.vendor_product_id || snapshotItem.vendor_product_id || null,
      quantity,
      unit: cartItem.unit ?? snapshotItem.unit,
      unitQuantity: Number(cartItem.unit_quantity ?? snapshotItem.unit_quantity ?? 1),
      sellerId: cartItem.seller_id || snapshotItem.seller_id || null,
      sellerPrice,
      sellerLineTotal,
      buyerPrice,
      buyerLineTotal,
      commission: Number(snapshotItem.commission ?? (quantity > 0 ? Math.round(commissionTotal / quantity) : commissionTotal)),
      commissionTotal,
      buyerCommission: Number(snapshotItem.buyer_commission ?? (quantity > 0 ? Math.round(buyerCommissionTotal / quantity) : buyerCommissionTotal)),
      buyerCommissionTotal,
      sellerCommission: Number(snapshotItem.seller_commission ?? (quantity > 0 ? Math.round(sellerCommissionTotal / quantity) : sellerCommissionTotal)),
      sellerCommissionTotal,
      isRefunded: false,
      refundAmt: 0,
      sellerNetEarning,
      commissionMode: modeKey,
    };
  });
}

export function withRefundStatus(order: any, refundSources: any[] = []) {
  const refundMap = new Map<string, number>();

  normalizeRefundItems(refundSources).forEach((refundItem) => {
    const key = getRefundKey(refundItem);
    if (!key) return;
    refundMap.set(key, Math.max(refundMap.get(key) || 0, Number(refundItem.refund_amount || 0)));
  });

  return getOrderSnapshotItems(order).map((item) => {
    const candidateKeys = getItemMatchKeys(item);
    let refundAmt = 0;
    for (const k of candidateKeys) {
      // Match exact composite key first, then loose match
      for (const [refundKey, amt] of refundMap.entries()) {
        if (refundKey === k) { refundAmt = amt; break; }
      }
      if (refundAmt > 0) break;
    }
    return {
      ...item,
      isRefunded: refundAmt > 0,
      refundAmt,
    };
  });
}

export function getAdjustedOrderFinancials(order: any, refundSources: any[] = []) {
  const items = withRefundStatus(order, refundSources);
  const activeItems = items.filter((item) => !item.isRefunded);
  const orderAmount = items.reduce((sum, item) => sum + item.sellerLineTotal, 0);
  const totalCommission = activeItems.reduce((sum, item) => sum + item.commissionTotal, 0);
  const buyerCommission = activeItems.reduce((sum, item) => sum + item.buyerCommissionTotal, 0);
  const sellerCommission = activeItems.reduce((sum, item) => sum + item.sellerCommissionTotal, 0);
  const agentPercentage = Number(order?.commission_snapshot?.agent_percentage ?? 0);
  const agentCommission = totalCommission > 0 ? Math.round(totalCommission * agentPercentage / 100) : 0;
  const platformFee = totalCommission - agentCommission;
  const sellerGross = activeItems.reduce((sum, item) => sum + item.sellerLineTotal, 0);
  // Mode-aware net: sum of per-item sellerNetEarning so embedded/buyer/seller/shared all reconcile.
  const sellerNet = activeItems.reduce((sum, item) => sum + item.sellerNetEarning, 0);
  const buyerItemsTotal = activeItems.reduce((sum, item) => sum + item.buyerLineTotal, 0);
  const refundTotal = items.reduce((sum, item) => sum + item.refundAmt, 0);

  return {
    items,
    activeItems,
    orderAmount,
    totalCommission,
    buyerCommission,
    sellerCommission,
    agentCommission,
    platformFee,
    sellerGross,
    sellerNet,
    buyerItemsTotal,
    refundTotal,
    buyerPayableTotal: buyerItemsTotal + Number(order?.transport_fee || 0),
  };
}