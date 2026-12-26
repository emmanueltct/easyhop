import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const archiveMigration = readFileSync(
  "supabase/migrations/20261016120000_admin_order_archive.sql",
  "utf8",
);
const adminOrders = readFileSync("src/components/admin/AdminOrderManagement.tsx", "utf8");
const customerOrders = readFileSync("src/pages/MyOrders.tsx", "utf8");
const cloudinaryFunction = readFileSync("supabase/functions/cloudinary-sign/index.ts", "utf8");
const cloudinaryEnvScript = readFileSync("scripts/cloudinary-function-env.mjs", "utf8");

describe("admin order archive and Cloudinary function setup", () => {
  it("hides archived orders from customers while preserving admin access and audit history", () => {
    expect(archiveMigration).toMatch(/ADD COLUMN IF NOT EXISTS archived_at timestamptz/);
    expect(archiveMigration).toMatch(/auth\.uid\(\) = user_id AND archived_at IS NULL/);
    expect(archiveMigration).toMatch(/ROW\(NEW\.archived_at, NEW\.archived_by, NEW\.archived_reason\)[\s\S]*IS DISTINCT FROM ROW\(OLD\.archived_at, OLD\.archived_by, OLD\.archived_reason\)/);
    expect(archiveMigration).toMatch(/CREATE POLICY "Buyers can update own unarchived orders"/);
    expect(archiveMigration).toMatch(/SECURITY DEFINER/);
    expect(archiveMigration).toMatch(/public\.has_role\(admin_id, 'admin'::public\.app_role\)/);
    expect(archiveMigration).toMatch(/INSERT INTO public\.admin_activity_logs/);
    expect(archiveMigration).toMatch(/NOTIFY pgrst, 'reload schema'/);
    expect(adminOrders).toMatch(/rpc\("set_customer_order_archived"/);
    expect(adminOrders).toMatch(/Hide from customer/);
    expect(adminOrders).toMatch(/Restore for customer/);
    expect(customerOrders).toMatch(/\.is\("archived_at", null\)/);
  });

  it("uses server-side Cloudinary credentials and the canonical Supabase CORS headers", () => {
    expect(cloudinaryFunction).toMatch(/from "npm:@supabase\/supabase-js@2\/cors"/);
    expect(cloudinaryFunction).toMatch(/requiredEnv\("CLOUDINARY_API_KEY"\)/);
    expect(cloudinaryFunction).toMatch(/requiredEnv\("CLOUDINARY_API_SECRET"\)/);
    expect(cloudinaryFunction).not.toMatch(/import\.meta\.env\.VITE_CLOUDINARY/);
    expect(cloudinaryEnvScript).toMatch(/"CLOUDINARY_API_KEY"/);
    expect(cloudinaryEnvScript).toMatch(/"CLOUDINARY_API_SECRET"/);
    expect(cloudinaryEnvScript).toMatch(/requiredNames\.map/);
  });
});
