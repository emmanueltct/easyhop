# Plan: Delivery/Pickup, Promotions & EN/RW Multi-language

Three independent features. Shipping them in order below.

---

## 1. Checkout delivery & recipient step

New required step on cart checkout with four modes:

- **Deliver to me** — pick a saved address or drop a GPS pin (existing `delivery_addresses` flow).
- **Call me for pickup** — buyer's own phone from profile; agent calls when ready.
- **Someone else will receive** — recipient name + phone + address/note (validated).
- **Self pickup at market** — no delivery fee, no address; shows market pickup info.

### Data
Add to `orders`:
- `fulfillment_type` text: `deliver_self` | `call_pickup` | `deliver_other` | `self_pickup`
- `recipient_name`, `recipient_phone`, `pickup_note` (nullable)

Delivery fee zeroed for `self_pickup` and `call_pickup`. Existing `delivery_address_id` / `delivery_distance_km` still used for delivery modes.

### UI
- New `FulfillmentStep` component in checkout with 4 radio cards + conditional form.
- Validation with zod (phone regex, name length, note ≤300 chars).
- Order detail views (buyer/admin/agent/driver) show the fulfillment badge + recipient details when applicable.

---

## 2. Product promotions on home

Fully automatic candidate detection, admin can unlist.

### Data
New table `product_promotions`:
- `product_id`, `reason` (`discount` | `promotional` | `recommended` | `trending_today` | `trending_yesterday`)
- `auto_generated` bool, `hidden` bool (admin unlisted), `score` int
- Unique on `(product_id, reason)`

Nightly refresh via a Postgres function `refresh_product_promotions()` invoked by a scheduled edge function (or on-demand from admin). Rules:
- `discount` → any product with active `product_discounts` row
- `trending_today` / `trending_yesterday` → top N by order-item count in the last 24h / 24-48h
- `promotional` / `recommended` → manually flagged (kept for admin curation later)

### UI
- New home section `PromotionsSection` between Categories and Markets: horizontal snap cards showing product + reason badge (color-coded).
- New admin tab **Promotions**: list of active promotions, filter by reason, toggle `hidden`, "Refresh now" button.

---

## 3. Multi-language (EN default, RW switcher)

Full coverage: UI strings + admin content (products, categories, markets, CMS).

### Library
- `i18next` + `react-i18next` + `i18next-browser-languagedetector`.
- Two resource files: `src/i18n/en.json`, `src/i18n/rw.json`.
- Language persisted in `localStorage`; switcher in header dropdown and mobile menu.

### Schema additions (nullable, falls back to existing columns)
- `products.name_rw`, `products.description_rw`
- `categories.name_rw`
- `markets.name_rw`, `markets.description_rw`
- `cms_pages.title_rw`, `cms_pages.content_rw`, `cms_pages.subtitle_rw`
- `village_products.name_rw`

Existing columns remain the English source of truth. A tiny `t(row, field)` helper picks `<field>_rw` when the active language is `rw` and the value exists, else falls back.

### Admin
- Every admin form gets an optional RW field next to the EN field (product name, description, category name, market name, CMS content).
- No migration of existing data — admins fill RW at their own pace.

### UI strings
- Migrate visible UI copy (buttons, nav, empty states, toasts) to `t('key')` in a phased sweep starting with high-traffic surfaces: Header, MobileNav, HeroSection, ProductCard, CartDrawer, Checkout, MyOrders, Login/Signup, Footer. Remaining pages migrated opportunistically.

### Switcher
- Globe icon in Header dropdown (desktop) and in mobile overlay menu.
- Toggles between "English" and "Kinyarwanda", writes to localStorage, i18n reloads instantly.

---

## Order of implementation

1. Migration for all three features in one call (orders columns, `product_promotions`, `_rw` columns, refresh function).
2. i18n scaffolding + switcher + Header/MobileNav strings (foundation the other features will reuse).
3. Checkout fulfillment step + order views.
4. Promotions home section + admin tab + refresh function.
5. Extend i18n coverage to remaining high-traffic pages and add RW inputs to admin forms.

Not breaking existing behavior: all new columns nullable, existing flows default to `deliver_self` for legacy orders, home section only renders when promotions exist, UI stays English until admin adds RW text.
