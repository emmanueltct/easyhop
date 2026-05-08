export function buildRefundCompositeKey(item: {
  id?: string | null;
  order_item_status_id?: string | null;
  vendor_product_id?: string | null;
  vendorProductId?: string | null;
  seller_id?: string | null;
  sellerId?: string | null;
  variation_id?: string | null;
  variationId?: string | null;
  product_id?: string | null;
  productId?: string | null;
  product_name?: string | null;
  productName?: string | null;
  name?: string | null;
  unit?: string | null;
  unit_price?: number | string | null;
  unitPrice?: number | string | null;
  buyerPrice?: number | string | null;
  sellerPrice?: number | string | null;
  quantity?: number | string | null;
}) {
  const lineId = item.order_item_status_id ?? item.id ?? "";
  const vendorProductId = item.vendor_product_id ?? item.vendorProductId ?? "";
  const sellerId = item.seller_id ?? item.sellerId ?? "";
  const variationId = item.variation_id ?? item.variationId ?? "";
  const productId = item.product_id ?? item.productId ?? "";
  const productName = item.product_name ?? item.productName ?? item.name ?? "";
  const unit = item.unit ?? "";
  const unitPrice = item.unit_price ?? item.unitPrice ?? item.buyerPrice ?? item.sellerPrice ?? "";
  const quantity = item.quantity ?? "";

  return `${lineId}|${vendorProductId}|${sellerId}|${variationId}|${productId}|${productName}|${unit}|${unitPrice}|${quantity}`;
}

export function buildRefundMatchKeys(item: any) {
  const lineId = item?.order_item_status_id ?? item?.id ?? "";
  const vendorProductId = item?.vendor_product_id ?? item?.vendorProductId ?? "";
  const sellerId = item?.seller_id ?? item?.sellerId ?? "";
  const variationId = item?.variation_id ?? item?.variationId ?? "";
  const productId = item?.product_id ?? item?.productId ?? "";
  const productName = item?.product_name ?? item?.productName ?? item?.name ?? "";
  const unit = item?.unit ?? "";
  const unitPrice = item?.unit_price ?? item?.unitPrice ?? item?.buyerPrice ?? item?.sellerPrice ?? "";
  const quantity = item?.quantity ?? "";

  return [
    buildRefundCompositeKey(item),
    lineId ? `line:${lineId}` : "",
    vendorProductId ? `vendor-product:${vendorProductId}` : "",
    variationId ? `variation:${sellerId}|${variationId}` : "",
    productId && (unit || unitPrice) ? `package:${sellerId}|${productId}|${productName}|${unit}|${unitPrice}|${quantity}` : "",
    productId && unitPrice ? `product-price:${sellerId}|${productId}|${unitPrice}|${quantity}` : "",
    productName && (unit || unitPrice) ? `name-package:${sellerId}|${productName}|${unit}|${unitPrice}|${quantity}` : "",
    productName && unitPrice ? `name-price:${sellerId}|${productName}|${unitPrice}|${quantity}` : "",
  ].filter(Boolean);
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

  const addRefundKeys = (item: any, amount: number) => {
    buildRefundMatchKeys(item).forEach((key) => {
      refundAmountByKey.set(key, Math.max(refundAmountByKey.get(key) || 0, amount));
    });
  };

  refunds.forEach((refund) => {
    const sourceItems = Array.isArray(refund?.refund_items) ? refund.refund_items : [refund];
    normalizeRefundItems(sourceItems || []).forEach((refundItem) => {
      const status = refundItem.order_item_status_id ? statusesById.get(refundItem.order_item_status_id) : undefined;
      const enriched = {
        ...refundItem,
        seller_id: refundItem.seller_id ?? status?.seller_id,
        vendor_product_id: refundItem.vendor_product_id ?? status?.vendor_product_id,
        variation_id: status?.variation_id,
        product_id: refundItem.product_id,
        product_name: refundItem.product_name ?? status?.product_name,
        unit: refundItem.unit ?? status?.unit,
        unit_price: refundItem.unit_price ?? status?.unit_price,
        quantity: refundItem.quantity ?? status?.quantity,
      };
      const amount = Number(refundItem.refund_amount || 0);

      if (refundItem.order_item_status_id) {
        refundAmountByStatusId.set(refundItem.order_item_status_id, Math.max(refundAmountByStatusId.get(refundItem.order_item_status_id) || 0, amount));
      }

      addRefundKeys(enriched, amount);
    });
  });

  itemStatuses.forEach((status) => {
    if (status.status !== "not_available") return;

    const amount = Number(status.refund_amount || 0);
    if (status.id) refundAmountByStatusId.set(status.id, Math.max(refundAmountByStatusId.get(status.id) || 0, amount));
    addRefundKeys(status, amount);
  });

  return {
    getRefundAmount(item: any) {
      if (item?.id && refundAmountByStatusId.has(item.id)) return refundAmountByStatusId.get(item.id) || 0;
      for (const key of buildRefundMatchKeys(item)) {
        const amount = refundAmountByKey.get(key) || 0;
        if (amount > 0) return amount;
      }
      return 0;
    },
    isRefunded(item: any) {
      return this.getRefundAmount(item) > 0;
    },
  };
}