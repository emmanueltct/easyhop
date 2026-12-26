import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  "supabase/migrations/20261011130000_order_item_reconciliation_relationship.sql",
  "utf8",
);
const reconciliation = readFileSync("src/components/admin/AdminCommissionReconciliation.tsx", "utf8");
const mapsFunction = readFileSync("supabase/functions/maps/index.ts", "utf8");

describe("order reconciliation and maps CORS contracts", () => {
  it("adds the nested orders relationship without dropping legacy order items", () => {
    expect(migration).toMatch(/ADD COLUMN product_id uuid/);
    expect(migration).toMatch(/FOREIGN KEY \(order_id\) REFERENCES public\.orders\(id\) NOT VALID/);
    expect(migration).toMatch(/CREATE INDEX order_item_statuses_order_id_idx/);
    expect(migration).toMatch(/UPDATE public\.order_item_statuses[\s\S]*cart_snapshot/);
  });

  it("selects the real order-item fields through the explicit foreign key", () => {
    expect(reconciliation).toMatch(/platform_fee,agent_commission,commission_snapshot/);
    expect(reconciliation).toMatch(/order_item_statuses!order_item_statuses_order_id_fkey\(product_id,seller_id,unit_price,quantity\)/);
  });

  it("uses the Supabase SDK CORS headers for preflight and JSON error responses", () => {
    expect(mapsFunction).toMatch(/from "npm:@supabase\/supabase-js@2\/cors"/);
    expect(mapsFunction).toMatch(/if \(req\.method === "OPTIONS"\) return new Response\("ok", \{ headers: corsHeaders \}\)/);
    expect(mapsFunction).toMatch(/headers: \{ \.\.\.corsHeaders, "Content-Type": "application\/json" \}/);
  });
});
