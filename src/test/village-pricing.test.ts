import { describe, it, expect } from "vitest";
import {
  computeCommission,
  computeTransport,
  computePricing,
  vendorPricingFromRow,
  type VendorPricingConfig,
} from "@/lib/village-pricing";

const baseCfg = (overrides: Partial<VendorPricingConfig> = {}): VendorPricingConfig => ({
  transport_mode: "fixed",
  transport_fixed_amount: 1000,
  transport_free_above: null,
  transport_rules: [],
  commission_mode: "global_percentage",
  commission_payer: "buyer",
  commission_percent: 10,
  commission_fixed_amount: 0,
  commission_rules: [],
  ...overrides,
});

describe("computeCommission", () => {
  it("global_percentage: rounds correctly", () => {
    const cfg = baseCfg({ commission_mode: "global_percentage", commission_percent: 5 });
    expect(computeCommission(cfg, { subtotal: 10_000 }).amount).toBe(500);
    expect(computeCommission(cfg, { subtotal: 1_999 }).amount).toBe(100); // 99.95 → 100
  });

  it("fixed: returns the configured amount regardless of subtotal", () => {
    const cfg = baseCfg({ commission_mode: "fixed", commission_fixed_amount: 750 });
    expect(computeCommission(cfg, { subtotal: 100 }).amount).toBe(750);
    expect(computeCommission(cfg, { subtotal: 100_000 }).amount).toBe(750);
  });

  it("tiered (percent): picks the matching tier", () => {
    const cfg = baseCfg({
      commission_mode: "tiered",
      commission_rules: [
        { min_amount: 0, max_amount: 5000, percent: 10 },
        { min_amount: 5000, max_amount: 20000, percent: 7 },
        { min_amount: 20000, max_amount: null, percent: 5 },
      ],
    });
    expect(computeCommission(cfg, { subtotal: 4_000 }).amount).toBe(400);
    expect(computeCommission(cfg, { subtotal: 10_000 }).amount).toBe(700);
    expect(computeCommission(cfg, { subtotal: 50_000 }).amount).toBe(2_500);
  });

  it("tiered (fixed): supports fixed amount tiers", () => {
    const cfg = baseCfg({
      commission_mode: "tiered",
      commission_rules: [{ min_amount: 0, max_amount: null, fixed: 1_200 }],
    });
    expect(computeCommission(cfg, { subtotal: 9_999 }).amount).toBe(1_200);
  });

  it("returns 0 when no tier matches", () => {
    const cfg = baseCfg({
      commission_mode: "tiered",
      commission_rules: [{ min_amount: 100_000, max_amount: null, percent: 5 }],
    });
    const res = computeCommission(cfg, { subtotal: 1_000 });
    expect(res.amount).toBe(0);
    expect(res.notes.join("|")).toMatch(/No commission tier matched/);
  });
});

describe("computeTransport", () => {
  it("self_pickup forces transport to 0 even with fixed mode", () => {
    const cfg = baseCfg({ transport_mode: "fixed", transport_fixed_amount: 5_000 });
    expect(computeTransport(cfg, { subtotal: 10_000, delivery_choice: "self_pickup" }).amount).toBe(0);
  });

  it("free_above: free when subtotal >= threshold, else fixed amount", () => {
    const cfg = baseCfg({
      transport_mode: "free_above",
      transport_fixed_amount: 1_500,
      transport_free_above: 30_000,
    });
    expect(computeTransport(cfg, { subtotal: 10_000, delivery_choice: "delivery" }).amount).toBe(1_500);
    expect(computeTransport(cfg, { subtotal: 30_000, delivery_choice: "delivery" }).amount).toBe(0);
  });

  it("distance_range: matches the bracket", () => {
    const cfg = baseCfg({
      transport_mode: "distance_range",
      transport_rules: [
        { min_km: 0, max_km: 5, amount: 1_000 },
        { min_km: 5, max_km: 15, amount: 2_500 },
        { min_km: 15, max_km: null, amount: 5_000 },
      ] as any,
    });
    expect(computeTransport(cfg, { subtotal: 0, distance_km: 3, delivery_choice: "delivery" }).amount).toBe(1_000);
    expect(computeTransport(cfg, { subtotal: 0, distance_km: 12, delivery_choice: "delivery" }).amount).toBe(2_500);
    expect(computeTransport(cfg, { subtotal: 0, distance_km: 50, delivery_choice: "delivery" }).amount).toBe(5_000);
  });
});

describe("computePricing — buyer/vendor split", () => {
  it("BUYER pays commission: added to grand_total, vendor_net == subtotal", () => {
    const cfg = baseCfg({
      transport_mode: "fixed",
      transport_fixed_amount: 1_000,
      commission_mode: "global_percentage",
      commission_percent: 10,
      commission_payer: "buyer",
    });
    const r = computePricing(cfg, { subtotal: 20_000, delivery_choice: "delivery" });
    expect(r.transport).toBe(1_000);
    expect(r.commission).toBe(2_000);
    expect(r.buyer_addon).toBe(3_000);
    expect(r.grand_total).toBe(23_000);
    expect(r.vendor_net).toBe(20_000); // vendor keeps full subtotal
  });

  it("VENDOR pays commission: deducted from vendor_net, NOT added to grand_total", () => {
    const cfg = baseCfg({
      transport_mode: "fixed",
      transport_fixed_amount: 1_000,
      commission_mode: "global_percentage",
      commission_percent: 10,
      commission_payer: "vendor",
    });
    const r = computePricing(cfg, { subtotal: 20_000, delivery_choice: "delivery" });
    expect(r.commission).toBe(2_000);
    expect(r.buyer_addon).toBe(1_000); // only transport
    expect(r.grand_total).toBe(21_000); // subtotal + transport only
    expect(r.vendor_net).toBe(18_000); // 20000 - 2000
  });

  it("Self-pickup zeroes transport in the grand total", () => {
    const cfg = baseCfg({
      transport_mode: "fixed",
      transport_fixed_amount: 1_500,
      commission_payer: "buyer",
      commission_percent: 5,
    });
    const r = computePricing(cfg, { subtotal: 10_000, delivery_choice: "self_pickup" });
    expect(r.transport).toBe(0);
    expect(r.commission).toBe(500);
    expect(r.grand_total).toBe(10_500);
  });

  it("vendor_net never includes transport (transport is buyer-paid)", () => {
    const cfg = baseCfg({
      transport_mode: "fixed",
      transport_fixed_amount: 3_000,
      commission_payer: "vendor",
      commission_mode: "fixed",
      commission_fixed_amount: 800,
    });
    const r = computePricing(cfg, { subtotal: 15_000, delivery_choice: "delivery" });
    expect(r.vendor_net).toBe(14_200); // 15000 - 800
    expect(r.grand_total).toBe(18_000); // 15000 + 3000 transport
  });
});

describe("vendorPricingFromRow", () => {
  it("falls back to safe defaults when fields are missing", () => {
    const cfg = vendorPricingFromRow({});
    expect(cfg.transport_mode).toBe("negotiable");
    expect(cfg.commission_mode).toBe("global_percentage");
    expect(cfg.commission_payer).toBe("buyer");
    expect(cfg.commission_percent).toBe(0);
    expect(cfg.transport_rules).toEqual([]);
  });

  it("preserves provided values", () => {
    const cfg = vendorPricingFromRow({
      transport_mode: "fixed",
      transport_fixed_amount: 1_500,
      commission_mode: "tiered",
      commission_payer: "vendor",
      commission_rules: [{ min_amount: 0, max_amount: null, percent: 5 }],
    });
    expect(cfg.transport_mode).toBe("fixed");
    expect(cfg.transport_fixed_amount).toBe(1_500);
    expect(cfg.commission_payer).toBe("vendor");
    expect(cfg.commission_rules).toHaveLength(1);
  });
});
