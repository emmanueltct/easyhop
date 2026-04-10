// Commission calculator removed — kept as no-op stub for backward compatibility
export function useCommissionCalculator() {
  const calculateCommission = (sellerPrice: number, _marketId?: string) => ({
    sellerPrice,
    displayPrice: sellerPrice,
    commissionAmount: 0,
    agentFee: 0,
    platformFee: 0,
    method: "none",
    commissionMode: "none",
  });

  const applyCommission = (sellerPrice: number, _marketId?: string): number => sellerPrice;

  return { calculateCommission, applyCommission, loading: false, platformFees: null, rules: [] };
}

export const commissionModeLabels: Record<string, string> = {};
