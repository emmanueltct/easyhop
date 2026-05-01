## Village Community Shopping & Delivery — Implementation Plan

A new module fully separate from the existing marketplace (separate tables, pages, admin sections). Orders are sent to vendors via WhatsApp deep-link.

### 1. Database (new tables, no FKs to existing marketplace data)

- `village_districts` — id, name
- `village_sectors` — id, district_id, name
- `village_business_areas` — id, sector_id, name
- `village_vendors` — id, business_area_id, name, business_name, phone, blocked (bool), created_at
- `village_products` — id, name, default_unit, image_url (catalog defined by admin)
- `village_vendor_products` — id, vendor_id, product_id, unit, price (vendor's offering)
- `village_orders` — id, buyer_user_id (nullable for guests), buyer_name, buyer_phone, vendor_id, business_area_id, sector_id, district_id, subtotal, transport, commission, total_paid, refund_amount, status (`pending|confirmed|delivered|cancelled`), notes, created_at
- `village_order_items` — id, order_id, product_id, product_name, unit, quantity, unit_price, total, unavailable (bool), refund_amount, comment
- `village_settings` — singleton: `feature_enabled` (bool), `commission_percent`, `transport_default`, `whatsapp_template`

RLS:
- Public read for `districts/sectors/business_areas/vendors (where not blocked)/products/vendor_products`
- Admin full CRUD on all village_* tables
- `village_orders` / `village_order_items`: insert allowed for anyone (anon allowed for guest checkout) or restrict to authenticated; buyers see own; admins see all; vendors (if linked to a user) optional later
- `village_settings`: public read, admin update

Refund hook: when order item flagged `unavailable` with refund_amount, and buyer_user_id is set, post a `refund_credit_locked` then `refund_credit` entry into existing `wallet_ledger` via a new SECURITY DEFINER function `village_post_refund(order_id)` (admin-triggered).

### 2. Frontend pages (new, under `/village/*`)

- `src/pages/village/VillageHome.tsx` — `/village` — landing with location selector
- `src/pages/village/VillageVendors.tsx` — `/village/vendors?area=...`
- `src/pages/village/VillageVendorShop.tsx` — `/village/vendors/:id` — product list + cart drawer (local state only, NOT existing CartContext)
- `src/pages/village/VillageCheckout.tsx` — `/village/checkout` — totals validation + WhatsApp send
- `src/pages/village/VillageMyOrders.tsx` — `/village/my-orders` — buyer's village orders

New context: `src/contexts/VillageCartContext.tsx` — isolated local cart (vendor-locked), persisted in localStorage.

### 3. Homepage entry button

- Add `<VillageShopCTA />` in `src/components/home/HeroSection.tsx` — a prominent "Shop in Your Village" button.
- Visibility controlled by `village_settings.feature_enabled` (fetched on mount).

### 4. WhatsApp order delivery

On checkout submit:
1. Validate `total_paid === subtotal + transport + commission` (block if mismatch).
2. Insert `village_orders` + `village_order_items`.
3. Build message from template:
   ```
   Order of {buyer_name} / {buyer_phone}
   -----------------details----------------
   1. {product} {qty}{unit} x {price} = {total}
   ...
   ----------------------
   Subtotal: xxx
   Transport: xxx
   Commission: xxx
   Total Paid: xxx
   ```
4. Open `https://wa.me/{vendor_phone}?text={encoded}` in new tab.

### 5. Admin module

New `src/components/admin/village/` with sub-components, surfaced as a single new admin tab `village` that has inner tabs:
- **Settings** — toggle feature on/off, commission %, default transport, WhatsApp template
- **Locations** — districts, sectors, business areas (CRUD)
- **Vendors** — CRUD, block/unblock, assign business area
- **Products** — global product catalog CRUD
- **Vendor Products** — assign products + unit + price per vendor
- **Orders** — list with summary columns (buyer, seller, area/sector/district, date, total). Expandable row shows full markup-style block (subtotal, transport, commission, paid, refunds, payment name, seller). Status updates: confirm / delivered / cancelled. Per-item: mark unavailable + refund amount → triggers refund.
- **Reports** — filter by date range, business area, vendor; aggregates total sales, total refunds, orders by area/vendor; export to **Excel** (using `xlsx` npm package) and **PDF** (using `jspdf` + `jspdf-autotable`).

Add `village` to the `Tab` type and tabs array in `AdminDashboard.tsx`.

### 6. Routing (`src/App.tsx`)

Add public routes:
- `/village`
- `/village/vendors`
- `/village/vendors/:id`
- `/village/checkout`
- `/village/my-orders` (protected)

### 7. Refund → wallet integration

- DB function `village_approve_unavailable(item_id)` (SECURITY DEFINER, admin only): marks item unavailable, sets `refund_amount`, updates order `refund_amount` total, and if `buyer_user_id` is set, inserts a `refund_credit` entry directly into `wallet_ledger` via existing `post_wallet_entry` (unlocked, ready to withdraw).
- Guest orders (no user): refund recorded in village_orders only; admin handles offline.

### 8. Separation guarantees

- New tables, all prefixed `village_*`
- New context `VillageCartContext` (does not touch `CartContext`)
- New pages under `/village/*`
- New admin section, no edits to `AdminOrderManagement`, `AdminProductManagement`, etc.
- Only shared touchpoints: `wallet_ledger` (for refunds to existing buyer wallets) and `AdminDashboard.tsx` (one new tab entry) and `HeroSection.tsx` (one new CTA).

### 9. Files to create / edit

**Create:**
- Migration: `supabase/migrations/<ts>_village_module.sql` (tables, RLS, refund function)
- `src/contexts/VillageCartContext.tsx`
- `src/pages/village/VillageHome.tsx`
- `src/pages/village/VillageVendors.tsx`
- `src/pages/village/VillageVendorShop.tsx`
- `src/pages/village/VillageCheckout.tsx`
- `src/pages/village/VillageMyOrders.tsx`
- `src/components/home/VillageShopCTA.tsx`
- `src/components/admin/village/VillageAdminPanel.tsx` (with sub-tabs)
- `src/components/admin/village/VillageSettings.tsx`
- `src/components/admin/village/VillageLocations.tsx`
- `src/components/admin/village/VillageVendors.tsx`
- `src/components/admin/village/VillageProducts.tsx`
- `src/components/admin/village/VillageVendorProducts.tsx`
- `src/components/admin/village/VillageOrders.tsx`
- `src/components/admin/village/VillageReports.tsx`
- `src/lib/village-export.ts` (Excel + PDF helpers)
- `src/hooks/useVillageSettings.ts`

**Edit:**
- `src/App.tsx` — add 5 routes + `VillageCartProvider`
- `src/components/home/HeroSection.tsx` — add CTA
- `src/pages/AdminDashboard.tsx` — add `village` tab

**Dependencies:** add `xlsx`, `jspdf`, `jspdf-autotable` (PDF/Excel exports).

### Open questions before implementation

1. Should village checkout require login, or allow guest buyers (name + phone only)?
2. For guest orders, refunds cannot go to a wallet — should we require login at checkout to enable refunds, or just record refunds in admin?
3. Commission: fixed % from settings, or per-vendor configurable?
