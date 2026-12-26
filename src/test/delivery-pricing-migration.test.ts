import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync("supabase/migrations/20261011140000_delivery_load_profiles_and_trip_pricing.sql", "utf8");
const unitMigration = readFileSync("supabase/migrations/20261011150000_unit_quantity_transport_rules.sql", "utf8");
const progressiveMigration = readFileSync("supabase/migrations/20261012120000_progressive_transport_distance_charges.sql", "utf8");
const baseDistanceMigration = readFileSync("supabase/migrations/20261015120000_transport_base_distance_pricing.sql", "utf8");
const quantityDisplayUnitMigration = readFileSync("supabase/migrations/20261015130000_transport_quantity_display_units.sql", "utf8");
const productShippingMeasurementMigration = readFileSync("supabase/migrations/20261015140000_product_shipping_measurements_transport_limits.sql", "utf8");
const baseMigration = readFileSync("supabase/migrations/20261011120000_transport_modes_market_pricing.sql", "utf8");
const mapsFunction = readFileSync("supabase/functions/maps/index.ts", "utf8");
const transportAdmin = readFileSync("src/components/admin/AdminTransportModes.tsx", "utf8");
const cartDrawer = readFileSync("src/components/cart/CartDrawer.tsx", "utf8");

describe("market delivery pricing contracts", () => {
  it("uses Geoapify driving routes from stored market coordinates and persists an owner-bound quote", () => {
    expect(mapsFunction).toMatch(/\.from\("markets"\)[\s\S]*?\.select\("lat,lng"\)/);
    expect(mapsFunction).toMatch(/GEOAPIFY_URL = "https:\/\/api\.geoapify\.com\/v1"/);
    expect(mapsFunction).toMatch(/geoapify<GeoapifyRouteResponse>\("\/routing"/);
    expect(mapsFunction).toMatch(/mode: "drive"/);
    expect(mapsFunction).toMatch(/routeResponse\.results\?\.\[0\]/);
    expect(mapsFunction).toMatch(/Number\(route\.distance\) \/ 1000/);
    expect(mapsFunction).toMatch(/\.from\("delivery_quotes"\)[\s\S]*?user_id: userId[\s\S]*?market_id: marketId/);
    expect(mapsFunction).toMatch(/No driving route found to this location/);
  });

  it("stores shipping measurements per variation and restricts profile writes to admins", () => {
    expect(migration).toMatch(/variation_id uuid PRIMARY KEY REFERENCES public\.product_variations/);
    expect(migration).toMatch(/weight_kg_per_unit numeric/);
    expect(migration).toMatch(/volume_liters_per_unit numeric/);
    expect(migration).toMatch(/public\.has_role\(auth\.uid\(\), 'admin'\)/);
  });

  it("normalizes supported mass and volume units and requires configured profiles for other dimensions", () => {
    expect(migration).toMatch(/unit_quantity \* qty \/ 1000/);
    expect(migration).toMatch(/'kg','kilogram','kilograms'/);
    expect(migration).toMatch(/'g','gram','grams'/);
    expect(migration).toMatch(/'l','liter','liters','litre','litres'/);
    expect(migration).toMatch(/'ml','milliliter','milliliters','millilitre','millilitres'/);
    expect(migration).toMatch(/Complete the shipping profile for this item/);
  });

  it("calculates trips from weight and volume, supports multiple trip policy, and applies bounded rounded fees", () => {
    expect(migration).toMatch(/ceil\(weight_kg \/ pricing\.max_weight_kg\)/);
    expect(migration).toMatch(/ceil\(volume_liters \/ pricing\.max_volume_liters\)/);
    expect(migration).toMatch(/GREATEST\(trips_by_weight, trips_by_volume, 1\)/);
    expect(migration).toMatch(/pricing\.allow_multiple_trips/);
    expect(migration).toMatch(/round\(GREATEST\(raw_fee, pricing\.minimum_delivery_fee\)\)/);
    expect(migration).toMatch(/LEAST\(final_fee, pricing\.maximum_delivery_fee\)/);
    expect(migration).toMatch(/IF free_delivery THEN final_fee := 0/);
    expect(migration).toMatch(/distance_fee_per_km \* trips/);
  });

  it("applies market and mode additional fees and saves a quote breakdown on the order", () => {
    expect(migration).toMatch(/CREATE TABLE public\.transport_additional_fees/);
    expect(migration).toMatch(/market_id IS NULL OR fee\.market_id = p_market_id::uuid/);
    expect(migration).toMatch(/COALESCE\(p_distance_km, 0\) >= scoped\.minimum_distance_km/);
    expect(migration).toMatch(/maximum_distance_km IS NULL OR COALESCE\(p_distance_km, 0\) <= scoped\.maximum_distance_km/);
    expect(migration).toMatch(/ADD COLUMN delivery_pricing_breakdown jsonb/);
    expect(migration).toMatch(/NEW\.delivery_pricing_breakdown := charge/);
  });

  it("keeps server-side quote validation and order recalculation in place", () => {
    expect(baseMigration).toMatch(/id = p_quote_id AND user_id = auth\.uid\(\) AND market_id = p_market_id/);
    expect(migration).toMatch(/id = NEW\.delivery_quote_id AND user_id = NEW\.user_id AND market_id = NEW\.market_id/);
    expect(migration).toMatch(/q\.created_at < now\(\) - interval '2 hours'/);
    expect(migration).toMatch(/charge := public\.calculate_transport_charge\(NEW\.transport_mode_id/);
    expect(migration).toMatch(/NEW\.transport_fee := COALESCE\(\(charge->>'transport_fee'\)::integer, 0\)/);
    expect(migration).toMatch(/NOTIFY pgrst, 'reload schema'/);
  });

  it("normalizes compatible units while keeping count and packaging units separate", () => {
    expect(unitMigration).toMatch(/WHEN 'g' THEN 'kg'/);
    expect(unitMigration).toMatch(/WHEN 'ml' THEN 'liter'/);
    expect(unitMigration).toMatch(/WHEN 'bunches' THEN 'bunch'/);
    expect(unitMigration).toMatch(/WHEN 'pieces' THEN 'piece'/);
    expect(unitMigration).toMatch(/WHEN 'packs' THEN 'pack'/);
    expect(unitMigration).toMatch(/WHEN 'trays' THEN 'tray'/);
    expect(unitMigration).toMatch(/ELSE lower\(trim\(raw_unit\)\) END/);
    expect(unitMigration).toMatch(/normalized_quantity := normalized_quantity \/ 1000/);
    expect(unitMigration).toMatch(/jsonb_set\(unit_totals, ARRAY\[normalized_unit\]/);
  });

  it("uses selected variation profiles and inclusive, unbounded range boundaries", () => {
    expect(unitMigration).toMatch(/WHERE variation_id = variation\.id/);
    expect(unitMigration).toMatch(/unit_entry\.quantity >= r\.min_quantity/);
    expect(unitMigration).toMatch(/r\.max_quantity IS NULL OR unit_entry\.quantity <= r\.max_quantity/);
    expect(transportAdmin).toMatch(/unmatched totals add no range fee/i);
    expect(unitMigration).toMatch(/Active quantity ranges cannot overlap/);
  });

  it("supports primary, additive, highest-fee, and legacy strategies with market unit overrides", () => {
    expect(unitMigration).toMatch(/'legacy','primary_unit','sum_unit_ranges','highest_unit_range'/);
    expect(unitMigration).toMatch(/pricing\.quantity_pricing_strategy = 'primary_unit'/);
    expect(unitMigration).toMatch(/pricing\.quantity_pricing_strategy = 'sum_unit_ranges'/);
    expect(unitMigration).toMatch(/GREATEST\(range_fee, matched_fee\)/);
    expect(unitMigration).toMatch(/r\.market_id = p_market_id::uuid OR \(r\.market_id IS NULL AND NOT market_rules_exist\)/);
    expect(unitMigration).toMatch(/public\.has_role\(auth\.uid\(\), 'admin'\)/);
  });

  it("adds the selected quantity fee to both checkout totals and immutable order history", () => {
    expect(unitMigration).toMatch(/'unit_quantities', unit_totals/);
    expect(unitMigration).toMatch(/'quantity_range_fee', range_fee/);
    expect(unitMigration).toMatch(/NEW\.delivery_pricing_breakdown := charge/);
    expect(unitMigration).toMatch(/NOTIFY pgrst, 'reload schema'/);
    expect(progressiveMigration).toMatch(/amount := amount \+ segment_km \* band\.fee_per_km/);
    expect(progressiveMigration).toMatch(/quantity_range_fee/);
    expect(progressiveMigration).toMatch(/IF position\('quantity_range_fee' IN fee_assignment\) = 0 THEN/);
    expect(progressiveMigration).toMatch(/regexp_replace\(definition/);
    expect(progressiveMigration).not.toMatch(/Could not include configured quantity ranges in the order quantity fee/);
    expect(progressiveMigration).toMatch(/NOTIFY pgrst, 'reload schema'/);
  });

  it("starts progressive distance charges after the included base distance and explains missing measurements", () => {
    expect(baseDistanceMigration).toMatch(/distance <= included_distance[\s\S]*'amount', 0/);
    expect(baseDistanceMigration).toMatch(/GREATEST\(cursor_km, included_distance\)/);
    expect(baseDistanceMigration).toMatch(/distance - included_distance\) \* p_fallback_rate/);
    expect(baseDistanceMigration).toMatch(/pricing\.base_distance_km, pricing\.distance_fee_per_km/);
    expect(baseDistanceMigration).toMatch(/This transport option needs item weight/);
    expect(baseDistanceMigration).toMatch(/This transport option needs item volume/);
    expect(baseDistanceMigration).toMatch(/NOTIFY pgrst, 'reload schema'/);
  });

  it("converts admin-entered grams and millilitres to canonical quantity units", () => {
    expect(quantityDisplayUnitMigration).toMatch(/ADD COLUMN display_unit text/);
    expect(quantityDisplayUnitMigration).toMatch(/NEW\.min_quantity := NEW\.min_quantity \/ 1000/);
    expect(quantityDisplayUnitMigration).toMatch(/NEW\.max_quantity := NEW\.max_quantity \/ 1000/);
    expect(transportAdmin).toMatch(/quantityUnitFactor/);
    expect(transportAdmin).toMatch(/display_unit: ruleForm\.unit\.trim\(\)/);
    expect(quantityDisplayUnitMigration).toMatch(/NOTIFY pgrst, 'reload schema'/);
  });

  it("hides unavailable customer options and shows admin configuration warnings", () => {
    expect(cartDrawer).toMatch(/transportOptions\.filter\(option => option\.available\)/);
    expect(cartDrawer).toMatch(/model_options \|\| \[\]\)\.filter\(model => model\.available\)/);
    expect(transportAdmin).toMatch(/customers will not see this transport mode/);
    expect(transportAdmin).toMatch(/Distance coverage ends at/);
    expect(transportAdmin).toMatch(/Weight rule warning/);
    expect(transportAdmin).toMatch(/Volume rule warning/);
  });

  it("lets admins add, edit, and remove measured shipping dimensions per product variation", () => {
    expect(transportAdmin).toMatch(/Shipping measurements for this variation/);
    expect(transportAdmin).toMatch(/every selling unit, including bunches, trays, pieces, bags, and packs/);
    expect(transportAdmin).toMatch(/Weight per sold unit/);
    expect(transportAdmin).toMatch(/Volume per sold unit/);
    expect(transportAdmin).toMatch(/Set distance pricing with the transport distance ranges above\. Existing saved pricing settings are preserved\./);
    expect(transportAdmin.slice(transportAdmin.indexOf("Section C · Special product transport rules"), transportAdmin.indexOf("function PricingFields"))).toMatch(/Set distance pricing/);
    expect(transportAdmin.slice(transportAdmin.indexOf("function PricingFields"))).not.toMatch(/Set distance pricing/);
    expect(transportAdmin).toMatch(/upsert\(profile, \{ onConflict: "variation_id" \}\)/);
    expect(transportAdmin).toMatch(/removeShippingMeasurement/);
    expect(productShippingMeasurementMigration).toMatch(/FROM public\.product_shipping_profiles WHERE variation_id = variation\.id/);
    expect(productShippingMeasurementMigration).toMatch(/handling_total := handling_total \+ 0/);
    expect(productShippingMeasurementMigration).toMatch(/NOTIFY pgrst, 'reload schema'/);
  });
});
