import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  "supabase/migrations/20261011120000_transport_modes_market_pricing.sql",
  "utf8",
);
const consolidationMigration = readFileSync(
  "supabase/migrations/20261011160000_consolidated_transport_distance_ranges.sql",
  "utf8",
);

describe("transport pricing migration compatibility", () => {
  it("seeds the new global default from existing platform delivery settings", () => {
    expect(migration).toMatch(/SELECT \* INTO pf FROM public\.platform_fees/);
    expect(migration).toMatch(/'Standard delivery'/);
    expect(migration).toMatch(/COALESCE\(pf\.delivery_base_price, 1500\)/);
    expect(migration).toMatch(/COALESCE\(pf\.delivery_base_km, 3\)/);
    expect(migration).toMatch(/COALESCE\(pf\.delivery_extra_per_km, 300\)/);
    expect(migration).toMatch(/sync_legacy_default_from_platform_fees/);
    expect(migration).toMatch(/sync_platform_fees_from_legacy_default/);
  });

  it("uses one database calculation for checkout previews and order insertion", () => {
    expect(migration).toMatch(/CREATE OR REPLACE FUNCTION public\.calculate_transport_charge/);
    expect(migration).toMatch(/public\.calculate_transport_charge\(m\.id, p_market_id, q\.distance_km/);
    expect(migration).toMatch(/charge := public\.calculate_transport_charge\(NEW\.transport_mode_id/);
    expect(migration).toMatch(/Older clients have no mode selector[\s\S]*SELECT id INTO NEW\.transport_mode_id FROM transport_modes WHERE legacy_default AND active/);
  });

  it("keeps quote ownership, market, destination, and expiration validation", () => {
    expect(migration).toMatch(/id = p_quote_id AND user_id = auth\.uid\(\) AND market_id = p_market_id/);
    expect(migration).toMatch(/created_at < now\(\) - interval '2 hours'/);
    expect(migration).toMatch(/id = NEW\.delivery_quote_id AND user_id = NEW\.user_id AND market_id = NEW\.market_id/);
    expect(migration).toMatch(/abs\(q\.dest_lat - NEW\.delivery_lat\)/);
  });

  it("replaces a global price with an active market override and preserves legacy quantity tiers", () => {
    expect(migration).toMatch(/WHERE mode_id = p_mode_id AND market_id = p_market_id::uuid AND active/);
    expect(migration).toMatch(/WHERE mode_id = p_mode_id AND market_id IS NULL AND active/);
    expect(migration).toMatch(/FROM public\.transport_quantity_rules r/);
    expect(migration).toMatch(/NEW\.transport_fee := COALESCE\(\(charge->>'transport_fee'\)::integer, 0\)/);
    expect(migration).toMatch(/pricing\.base_fee \+ round\(GREATEST\(COALESCE\(p_distance_km, 0\) - pricing\.base_distance_km, 0\) \* pricing\.distance_fee_per_km\)/);
    expect(migration).toMatch(/round\(weight_kg \* pricing\.weight_fee_per_kg\)/);
    expect(migration).toMatch(/round\(volume_liters \* pricing\.volume_fee_per_liter\)/);
    expect(migration).toMatch(/unknown_weight AND \(pricing\.max_weight_kg IS NOT NULL OR pricing\.weight_fee_per_kg > 0\)/);
    expect(migration).toMatch(/unknown_volume AND \(pricing\.max_volume_liters IS NOT NULL OR pricing\.volume_fee_per_liter > 0\)/);
  });

  it("routes progressive distance bands through the authoritative server calculator", () => {
    expect(consolidationMigration).toMatch(/CREATE TABLE public\.transport_distance_range_rules/);
    expect(consolidationMigration).toMatch(/Distance rates must decrease as distance ranges increase/);
    expect(consolidationMigration).toMatch(/Active distance ranges cannot overlap/);
    expect(consolidationMigration).toMatch(/calculate_progressive_transport_distance_charge/);
    expect(consolidationMigration).toMatch(/GREATEST\([\s\S]*previous\.max_distance_km \* previous\.fee_per_km/);
    expect(consolidationMigration).toMatch(/NOTIFY pgrst, 'reload schema'/);
  });

  it("migrates prior unit tiers and removes the strategy choice from the active admin panel", () => {
    const admin = readFileSync("src/components/admin/AdminTransportModes.tsx", "utf8");
    expect(consolidationMigration).toMatch(/INSERT INTO public\.transport_quantity_range_rules/);
    expect(consolidationMigration).toMatch(/quantity_pricing_strategy = 'sum_unit_ranges'/);
    expect(admin).toMatch(/quantity_pricing_strategy: "sum_unit_ranges"/);
    expect(admin).not.toMatch(/Quantity pricing strategy/);
    expect(admin).toMatch(/Transport distance ranges/);
  });

  it("lets admins configure route distance bands without legacy per-kilometre or dimensional rate fields", () => {
    const admin = readFileSync("src/components/admin/AdminTransportModes.tsx", "utf8");
    expect(admin).toMatch(/Transport distance ranges/);
    expect(admin).toMatch(/Minimum distance \(km\)/);
    expect(admin).toMatch(/Maximum distance \(exclusive, optional\)/);
    expect(admin).toMatch(/Rate per kilometre \(RWF\)/);
    expect(admin).not.toMatch(/Included distance \(km\)/);
    expect(admin).not.toMatch(/Fallback rate when no distance bands are configured/);
    expect(admin).not.toMatch(/Weight rate \(RWF\/kg\)/);
    expect(admin).not.toMatch(/Volume rate \(RWF\/litre\)/);
    expect(admin).not.toMatch(/numberInput\("free_delivery_threshold", "Free delivery from subtotal \(RWF\)"\)/);
    expect(admin).toMatch(/previousRangeId: splitOpenRange \? last!\.id : ""/);
    expect(admin).not.toMatch(/Set a maximum on the current final range before adding another range/);
    expect(admin).toMatch(/Saving this active range will end the current open range at its minimum distance/);
    expect(admin).toMatch(/\.update\(\{ max_distance_km: min \}\)\.eq\("id", distanceForm\.previousRangeId\)/);
  });
});
