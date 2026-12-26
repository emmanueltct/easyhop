/** Resolve the validated transport allocation saved with an order to one cart item. */
export function getOrderItemTransportModelName(order: any, variationId?: string | null): string | null {
  if (!variationId) return order?.transport_mode_name || null;

  const allocations = order?.delivery_pricing_breakdown?.additional_transports;
  if (Array.isArray(allocations)) {
    for (const allocation of allocations) {
      const containsItem = Array.isArray(allocation?.items)
        && allocation.items.some((item: any) => item?.variation_id === variationId);
      if (containsItem && typeof allocation.mode_name === "string") return allocation.mode_name;
    }
  }

  // Older orders may have a main model but no saved per-product allocation.
  return order?.transport_mode_name || null;
}
