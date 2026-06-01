# Customisation Plan

Three independent additions. Existing features stay intact.

## 1. SEO metadata on every page (with product share preview)

- Install `react-helmet-async`, wrap `<App />` with `HelmetProvider` in `src/main.tsx`.
- Create `src/components/seo/Seo.tsx` — a reusable component that sets `<title>`, `<meta description>`, canonical, Open Graph (`og:title`, `og:description`, `og:image`, `og:url`, `og:type`), Twitter Card (`summary_large_image`), and optional JSON-LD.
- Drop `<Seo …>` into the main pages: `Index`, `Markets`, `MarketDetail`, `Products`, `ProductDetail`, `CMSPage`, `Login`, `Signup`, `Wishlist`, `MyOrders`, `ContactSupport`, `NotFound`.
- For `ProductDetail`, populate `og:image` with the product's primary image and add `Product` JSON-LD (name, image, description, price) so shares on WhatsApp/Facebook show the product picture.
- Keep the static defaults in `index.html`; Helmet overrides per route.

## 2. Price option: optional title, description, image

Admin (Market Listings & Pricing, per option row):
- Add three optional inputs under the existing `unit / quantity / price` row of each price option:
  - **Option title** (short, ~40 chars)
  - **Short description** (~120 chars)
  - **Image** — upload via existing product image bucket
- Store on the existing `product_prices` row as new columns: `option_title text`, `option_description text`, `option_image text` (all nullable).

Product detail page:
- In the price-options selector (already added with "image + Add to cart per option"), when an option has a title/description/image, show them inside the option card: image thumbnail on the left, title (bold) + small description below the price. If none provided, fall back to the current layout — no visual regression.

Migration: `ALTER TABLE public.product_prices ADD COLUMN option_title text, ADD COLUMN option_description text, ADD COLUMN option_image text;`

## 3. Cart item note (per line)

- Add `note text` column to `cart_items` and to `order_items` (nullable).
- In `CartDrawer` row, add a small "Add note" icon-button next to the trash icon. Clicking opens a popover with a `<Textarea maxLength={300}>` + char counter + Save/Cancel. After saving, the note renders below the product name in **italic, 10px, muted** (`text-[10px] italic text-muted-foreground`). The button label switches to "Edit note".
- On checkout, copy each cart item's `note` into the corresponding `order_items.note` row.
- Display read-only note (same italic 10px style) in:
  - `AdminOrderManagement` order details
  - `MyOrders` order details
  - `AgentDashboard` / order processing views where `order_items` are listed
- Once order is placed, the note is read-only (no edit UI in order screens).

Migration: `ALTER TABLE public.cart_items ADD COLUMN note text; ALTER TABLE public.order_items ADD COLUMN note text;`

## Technical notes

- All new columns nullable → no backfill, no break.
- No RLS changes needed (columns inherit existing table policies).
- Helmet is purely client-side; existing static head in `index.html` remains the fallback for non-JS crawlers.
- Cart note 300 limit is character-based (word counting is unreliable for mixed scripts); UI labelled "max 300 characters".

## Out of scope
- Re-styling the existing cart layout beyond the new note button + italic note line.
- Rewriting admin Market Listings UI beyond adding the 3 optional fields.
- Generating new social share images (uses existing product images).
