export function buildRefundCompositeKey(item: {
  seller_id?: string | null;
  sellerId?: string | null;
  variation_id?: string | null;
  variationId?: string | null;
  product_id?: string | null;
  productId?: string | null;
  product_name?: string | null;
  productName?: string | null;
}) {
  const sellerId = item.seller_id ?? item.sellerId ?? "";
  const variationId = item.variation_id ?? item.variationId ?? "";
  const productId = item.product_id ?? item.productId ?? "";
  const productName = item.product_name ?? item.productName ?? "";

  return `${sellerId}|${variationId}|${productId}|${productName}`;
}

export function normalizeRefundItems(items: any[] = []) {
  const uniqueItems = new Map<string, any>();

  items.forEach((item) => {
    const key = item.order_item_status_id
      ? `status:${item.order_item_status_id}`
      : `item:${buildRefundCompositeKey(item)}|${item.reason || ""}`;

    const existing = uniqueItems.get(key);
    if (!existing) {
      uniqueItems.set(key, { ...item });
      return;
    }

    uniqueItems.set(key, {
      ...existing,
      seller_id: existing.seller_id || item.seller_id || null,
      product_id: existing.product_id || item.product_id || null,
      quantity: Math.max(Number(existing.quantity || 0), Number(item.quantity || 0)),
      unit_price: Math.max(Number(existing.unit_price || 0), Number(item.unit_price || 0)),
      refund_amount: Math.max(Number(existing.refund_amount || 0), Number(item.refund_amount || 0)),
      reason: existing.reason || item.reason || null,
    });
  });

  return Array.from(uniqueItems.values());
}

export function createRefundLookup(refunds: any[] = [], itemStatuses: any[] = []) {
  const refundAmountByKey = new Map<string, number>();
  const refundAmountByStatusId = new Map<string, number>();
  const statusesById = new Map((itemStatuses || []).map((item) => [item.id, item]));

  refunds.forEach((refund) => {
    normalizeRefundItems(refund?.refund_items || []).forEach((refundItem) => {
      const status = refundItem.order_item_status_id ? statusesById.get(refundItem.order_item_status_id) : undefined;
      const key = buildRefundCompositeKey({
        seller_id: refundItem.seller_id ?? status?.seller_id,
        variation_id: status?.variation_id,
        product_id: refundItem.product_id,
        product_name: refundItem.product_name ?? status?.product_name,
      });
      const amount = Number(refundItem.refund_amount || 0);

      if (refundItem.order_item_status_id) {
        refundAmountByStatusId.set(refundItem.order_item_status_id, Math.max(refundAmountByStatusId.get(refundItem.order_item_status_id) || 0, amount));
      }

      refundAmountByKey.set(key, Math.max(refundAmountByKey.get(key) || 0, amount));
    });
  });

  itemStatuses.forEach((status) => {
    if (status.status !== "not_available") return;

    const amount = Number(status.refund_amount || 0);
    const key = buildRefundCompositeKey(status);
    if (status.id) refundAmountByStatusId.set(status.id, Math.max(refundAmountByStatusId.get(status.id) || 0, amount));
    refundAmountByKey.set(key, Math.max(refundAmountByKey.get(key) || 0, amount));
  });

  return {
    getRefundAmount(item: any) {
      if (item?.id && refundAmountByStatusId.has(item.id)) return refundAmountByStatusId.get(item.id) || 0;
      return refundAmountByKey.get(buildRefundCompositeKey(item)) || 0;
    },
    isRefunded(item: any) {
      return this.getRefundAmount(item) > 0;
    },
  };
}