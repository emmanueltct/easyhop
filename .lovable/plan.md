## Scope

Six related changes to SokoFresh.

### 1. Home: render Dynamic Sections (partners / happy clients / testimonials)

- Add a new home component `DynamicSectionsRenderer.tsx` that fetches `dynamic_sections` where `active = true`, ordered by `sort_order`, and groups by `section_type`.
- Renders three sections: Trusted Partners, Happy Clients, Testimonials.
- **Mobile carousel**: 2 cards visible per slide, snap horizontal scroll, auto-advance every 4s, pause on touch, manual prev/next buttons.
- **Desktop**: standard responsive grid.
- Mounted in `src/pages/Index.tsx` between `FeaturedProducts` and `HowItWorks`.

### 2. Market hours / shop closure system

New table `shop_settings` (single row, admin-managed):

```
- is_open_24h boolean default false
- opening_time time default '08:00'
- closing_time time default '20:00'
- closed_message text — shown when blocked by hours
- emergency_closed boolean default false
- emergency_message text — shown when admin force-closed
- delivery_time_message text — e.g. "Your order will be delivered within 1-3 hours"
- updated_at, updated_by
```

RLS: anyone can `SELECT`; only admins `INSERT/UPDATE`.

New admin tab `AdminShopSettings.tsx` (added to Admin dashboard sidebar) to edit all the above.

`isShopOpen()` helper in `src/lib/shop-status.ts`:
- emergency_closed → closed
- is_open_24h → open
- else current time between opening_time and closing_time (handles overnight)

`CartContext.addToCart` calls `isShopOpen()`; if closed, shows toast with the configured message and aborts. Same guard at `VillageCartContext.addToCart`.

### 3. Hero section: display working hours

Update `HeroSection.tsx` to show a small badge: clock icon + "Open today 08:00 – 20:00" (or "Open 24/7" / "Currently closed: <message>"). Reads `shop_settings`.

### 4. Order placed confirmation message

After successful order insert in `CartDrawer.tsx`, the success toast / inline message appends `delivery_time_message` from `shop_settings` (e.g. "Your order will be delivered within 1-3 hours").

### 5. Order default status = `pending_payment` + admin payment confirmation

- Change `CartDrawer.tsx` insert: `status: "pending_payment"` (was `payment_confirmed`). Buyer still enters tx_id + amount as evidence (kept for admin to verify).
- In `AdminOrderManagement.tsx`, for orders in `pending_payment`, add a **"Confirm Payment"** action: dialog asks for `payment_tx_id` and `payment_amount` (pre-filled from buyer submission), validates `payment_amount === order.total`, then updates to `status: 'payment_confirmed'` and writes a row in `order_activity_logs`.
- After confirmation, existing assign-agent flow continues unchanged.
- `MyOrders` already labels `pending_payment` correctly — no change needed.

### 6. Mobile nav overlay

In `Header.tsx` mobile menu:
- Increase z-index to `z-[100]` and add a full-screen backdrop (`fixed inset-0 bg-background/95 backdrop-blur`).
- Body scroll locked when open.
- Panel slides over everything including `MobileNav` bottom bar.

## Technical notes

- Single migration creates `shop_settings` table + seeds one row.
- `dynamic_sections` table already exists — no schema change needed.
- All UI uses existing semantic tokens.
- No changes to commission/refund logic.

## Out of scope

- Editing `dynamic_sections` admin UI (already exists).
- Changing the buyer-side checkout requirement to enter MoMo tx_id (kept as evidence).
