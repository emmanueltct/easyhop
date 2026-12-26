import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  "supabase/migrations/20261013120000_customer_transport_model_choices.sql",
  "utf8",
);
const checkout = readFileSync("src/components/cart/CartDrawer.tsx", "utf8");
const admin = readFileSync("src/components/admin/AdminTransportModes.tsx", "utf8");
const quantityRulesMigration = readFileSync("supabase/migrations/20261014120000_product_transport_quantity_ranges.sql", "utf8");

describe("customer-selected product-specific transport", () => {
  it("preserves existing product defaults and limits alternatives to admin-configured models", () => {
    expect(migration).toMatch(/INSERT INTO public\.product_transport_rule_eligible_modes[\s\S]*secondary_mode_id/);
    expect(migration).toMatch(/Admins manage eligible product transport modes/);
    expect(migration).toMatch(/count\(DISTINCT em\.variation_id\) = cardinality/);
    expect(admin).toMatch(/Buyer-selectable active models with market pricing/);
    expect(admin).toMatch(/save_product_transport_quantity_rule/);
  });

  it("rechecks selected models against eligibility, market pricing, load, and the saved quote", () => {
    expect(migration).toMatch(/That model is not eligible for the assigned products/);
    expect(migration).toMatch(/calculate_transport_charge\(candidate_mode_id, p_market_id, p_distance_km, p_subtotal, group_items\)/);
    expect(migration).toMatch(/id = p_quote_id AND user_id = auth\.uid\(\) AND market_id = p_market_id/);
    expect(migration).toMatch(/calculate_transport_allocation_for_choices\(NEW\.transport_mode_id[\s\S]*transport_selections/);
    expect(migration).toMatch(/NOTIFY pgrst, 'reload schema'/);
  });

  it("shows model image, capacity, fee, product assignment, and recalculated choices", () => {
    expect(checkout).toMatch(/Choose transport for these products/);
    expect(checkout).toMatch(/Capacity:/);
    expect(checkout).toMatch(/chooseProductTransport/);
    expect(checkout).toMatch(/Recalculating transport fees/);
    expect(checkout).toMatch(/delivery_pricing_breakdown: isDelivery/);
  });

  it("shows merchandise prices and stores bounded delivery instructions on the order", () => {
    const cart = readFileSync("src/contexts/CartContext.tsx", "utf8");
    expect(checkout).toMatch(/Unit price: \{item\.unit_price\.toLocaleString\(\)\} RWF/);
    expect(checkout).toMatch(/Item total: \{\(item\.quantity \* item\.unit_price\)/);
    expect(checkout).toMatch(/Cart total: \{total\.toLocaleString\(\)\}/);
    expect(cart).toMatch(/i\.unit_price \* i\.quantity/);
    expect(checkout).toMatch(/additional_delivery_instructions: isDelivery[\s\S]*slice\(0, 1000\)/);
    expect(migration).toMatch(/ADD COLUMN additional_delivery_instructions text NOT NULL DEFAULT ''/);
    expect(migration).toMatch(/char_length\(additional_delivery_instructions\) <= 1000/);
  });

  it("keeps the optional delivery instructions in the existing order description flow", () => {
    expect(checkout).toMatch(/Additional delivery instructions/);
    expect(checkout).toMatch(/maxLength=\{1000\}/);
    expect(checkout).toMatch(/parts\.push\(`Additional delivery instructions:/);
    expect(checkout).toMatch(/Availability of special services is not guaranteed/);
  });

  it("supports admin-managed variation quantity ranges with unit, overlap, and market validation", () => {
    expect(quantityRulesMigration).toMatch(/CREATE TABLE public\.product_transport_quantity_rules/);
    expect(quantityRulesMigration).toMatch(/Rule unit must match the selected variation unit/);
    expect(quantityRulesMigration).toMatch(/Active quantity ranges for this variation cannot overlap/);
    expect(quantityRulesMigration).toMatch(/save_product_transport_quantity_rule/);
    expect(quantityRulesMigration).toMatch(/eligible model is inactive or has no active price for the product market/);
    expect(admin).toMatch(/Add quantity range/);
    expect(admin).toMatch(/Enable|Disable/);
    expect(admin).toMatch(/window\.confirm/);
    expect(admin).toMatch(/Minimum \(exclusive, zero allowed\)/);
  });

  it("evaluates summed variation quantities server-side and requires explicit buyer selection", () => {
    expect(quantityRulesMigration).toMatch(/sum\(GREATEST\(COALESCE\(\(cart_item\.value->>''quantity''/);
    expect(quantityRulesMigration).toMatch(/configured product transport ranges/);
    expect(quantityRulesMigration).toMatch(/product_transport_quantity_rule_modes rm/);
    expect(quantityRulesMigration).toMatch(/selection_required/);
    expect(checkout).toMatch(/Choose a transport model for every product-specific transport group/);
  });
});
