import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const locksMigration = readFileSync("supabase/migrations/20261017150000_admin_market_seller_cart_locks.sql", "utf8");
const enforcementMigration = readFileSync("supabase/migrations/20261017160000_enforce_seller_cart_locks.sql", "utf8");
const lockHook = readFileSync("src/hooks/useSellerPurchaseLocks.ts", "utf8");
const productCard = readFileSync("src/components/home/ProductCard.tsx", "utf8");
const productDetail = readFileSync("src/pages/ProductDetail.tsx", "utf8");
const cart = readFileSync("src/contexts/CartContext.tsx", "utf8");
const cartDrawer = readFileSync("src/components/cart/CartDrawer.tsx", "utf8");

describe("seller purchase locks", () => {
  it("stores admin-managed seller locks and exposes lock messages to buyers", () => {
    expect(locksMigration).toMatch(/seller_id uuid REFERENCES public\.profiles\(user_id\)/);
    expect(locksMigration).toMatch(/Anyone can view cart purchase locks/);
    expect(locksMigration).toMatch(/Admins can manage cart purchase locks/);
    expect(lockHook).toMatch(/\.in\("seller_id", ids\)/);
    expect(lockHook).toMatch(/Object\.fromEntries\(ids\.map\(id => \[id, LOOKUP_ERROR_MESSAGE\]\)\)/);
  });

  it("disables seller price and add controls on cards and product detail options", () => {
    expect(productCard).toMatch(/useSellerPurchaseLocks\(\[pricing\?\.sellerId\]\)/);
    expect(productCard).toMatch(/isSellerLocked = !!sellerLockMessage \|\| sellerLockLoading/);
    expect(productCard).toMatch(/isSellerLocked \? "cursor-not-allowed opacity-50"/);
    expect(productDetail).toMatch(/sellerLocksLoading \|\| !!sellerLockMessages\[ml\.sellerId\]/);
    expect(productDetail).toMatch(/const optionLocked = sellerLocksLoading \|\| !!sellerLockMessages\[pricing\.sellerId\]/);
    expect(productDetail).toMatch(/disabled=\{pricing\?\.status !== "active" \|\| !!pricing\?\.closed \|\| sellerPurchaseLocked/);
    expect(productDetail).toMatch(/disabled=\{isDisabled \|\| addingVariationIds\.includes\(v\.id\)\}/);
  });

  it("checks seller locks before cart inserts and quantity increases", () => {
    expect(cart).toMatch(/\.select\("message"\)\.eq\("seller_id", listing\.seller_id\)/);
    expect(cart).toMatch(/if \(sellerLock\?\.message\) \{[\s\S]*?return;[\s\S]*?\}/);
    expect(cart).toMatch(/if \(quantity > previousQuantity\) \{[\s\S]*?sellerLock/);
    expect(cart).toMatch(/Could not add item to cart/);
    expect(cartDrawer).toMatch(/disabled=\{!!sellerLockMessage \|\| isUpdatingQuantity\}/);
  });

  it("rejects unresolved listing matches and locked sellers in the database trigger", () => {
    expect(enforcementMigration).toMatch(/IF NOT FOUND OR listing_seller_id IS NULL THEN[\s\S]*?RAISE EXCEPTION/);
    expect(enforcementMigration).toMatch(/WHERE pl\.seller_id = listing_seller_id/);
    expect(enforcementMigration).toMatch(/IF lock_message IS NOT NULL THEN[\s\S]*?RAISE EXCEPTION/);
    expect(locksMigration).toMatch(/BEFORE INSERT OR UPDATE OF cart_id, product_id, variation_id, quantity/);
    expect(enforcementMigration).toMatch(/NOTIFY pgrst, 'reload schema'/);
  });
});
