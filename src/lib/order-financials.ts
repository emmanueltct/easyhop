export interface NormalizedOrderItem {
  productId?: string;
  productName?: string;
  variationId?: string;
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
}

/** Build composite key combining seller_id + variation_id + product_name to differentiate same product from different sellers */
function getRefundKey(item: any) {
  const seller = item?.seller_id || "";
  const variation = item?.variation_id || "";
  const product = item?.product_id || "";
  const name = item?.product_name || "";
  // Use multiple keys to maximize match chance
  return `${seller}|${variation}|${product}|${name}`;
}

function getItemMatchKeys(item: any) {
  const seller = item?.sellerId || item?.seller_id || "";
  const variation = item?.variationId || item?.variation_id || "";
  const product = item?.productId || item?.product_id || "";
  const name = item?.productName || item?.product_name || "";
  return [
    `${seller}|${variation}|${product}|${name}`,
    `${seller}||${product}|${name}`,
    `${seller}|||${name}`,
    `|${variation}||${name}`,
    `||${product}|${name}`,
  ];
}

export function getOrderSnapshotItems(order: any): NormalizedOrderItem[] {
  const cartItems = Array.isArray(order?.cart_snapshot) ? order.cart_snapshot : [];
  const snapshotItems = Array.isArray(order?.commission_snapshot?.items) ? order.commission_snapshot.items : [];

  return cartItems.map((cartItem: any, index: number) => {
    const snapshotItem = snapshotItems[index] || {};
    const quantity = Number(cartItem.quantity ?? snapshotItem.quantity ?? 1);
    const sellerPrice = Number(snapshotItem.seller_price ?? cartItem.unit_price ?? 0);
    const sellerLineTotal = Number(snapshotItem.seller_line_total ?? sellerPrice * quantity);
    const buyerPrice = Number(snapshotItem.buyer_price ?? cartItem.unit_price ?? sellerPrice);
    const buyerLineTotal = Number(snapshotItem.buyer_line_total ?? buyerPrice * quantity);
    const commissionTotal = Number(snapshotItem.commission_total ?? Math.max(0, buyerLineTotal - sellerLineTotal));
    const buyerCommissionTotal = Number(snapshotItem.buyer_commission_total ?? Math.max(0, buyerLineTotal - sellerLineTotal));
    const sellerCommissionTotal = Number(snapshotItem.seller_commission_total ?? 0);

    return {
      productId: cartItem.product_id,
      productName: cartItem.product_name,
      variationId: cartItem.variation_id,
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
    };
  });
}

export function withRefundStatus(order: any, refundSources: any[] = []) {
  const refundMap = new Map<string, number>();

  refundSources.forEach((refundItem) => {
    const key = getRefundKey(refundItem);
    if (!key) return;
    refundMap.set(key, (refundMap.get(key) || 0) + Number(refundItem.refund_amount || 0));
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
    // Loose fallback: match by seller_id + product_name only
    if (refundAmt === 0) {
      const sellerName = `${item.sellerId || ""}|||${item.productName || ""}`;
      for (const [refundKey, amt] of refundMap.entries()) {
        const parts = refundKey.split("|");
        if (parts[0] === (item.sellerId || "") && parts[3] === (item.productName || "") && (item.sellerId || item.productName)) {
          refundAmt = amt; break;
        }
      }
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
  const sellerNet = sellerGross - sellerCommission;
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