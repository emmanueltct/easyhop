# SokoFresh – Fixes and Improvements

## What was found
- **Buyer shows "Unknown"**: the seller dashboard reads the buyer's name from the profiles table, but no access rule allows sellers to read buyer profiles, so the lookup comes back empty.
- **Current Location**: checkout already uses device GPS (high accuracy), but it can reuse a cached position and has no map preview or clear denied/unavailable messages.
- **Goes well with this**: it only slides when there are more than 4 items, and its auto-slide resets on its own.
- **Seller images**: there is one seller photo per listing (Cloudinary URL + id). Option images are just a typed URL. Nothing deletes old Cloudinary images yet, so nothing is at risk today, but replacements leave orphan images behind.

## Changes

1. **Exact current location**
   - Force a fresh GPS reading (no cached or IP position, high accuracy, with a timeout).
   - Show the detected point on a small Google map with the accuracy radius. Use those exact coordinates for distance, fee and the saved order.
   - Clear messages when permission is denied, unavailable or timed out, plus a "choose on search instead" fallback.

2. **Buyer name for sellers**
   - Add a safe backend lookup that returns only the buyer's **name** for orders that contain the seller's items. No phone, email or address.
   - The seller dashboard uses it; "Unknown" only appears when no name exists at all.

3. **"Goes well with this" carousel**
   - Responsive visible count (about 2 on mobile, 3 on tablet, 4–5 on desktop), swipe/drag, arrows, dots.
   - Auto-slides only when items overflow, and pauses on hover, touch or drag.

4. **Price comparison images + modal**
   - Per option, pick the image in this order: that option's seller image → that seller's listing photo → admin product image → default.
   - Clicking an image opens a lightbox (close button, outside click, Esc) without leaving the page.

5. **Seller image: link or upload (new and edit)**
   - Each price option and the listing photo get two tabs: "Paste link" (checked by loading the image) or "Upload" (Cloudinary).
   - Same flow when adding a product and when editing an existing option.

6. **Safe Cloudinary replacement**
   - Store the Cloudinary id per option image.
   - New backend action "delete seller image": it checks that the caller owns the listing (seller_id + product + option + matching stored id) and only then deletes that exact Cloudinary asset. Admin product images and linked (non-Cloudinary) images are never deleted.
   - Old image is deleted only after the new one saves successfully.

7. **Security checks**
   - Confirm sellers can only change their own listings, options and image fields. Re-run the security linter and test as two sellers.

## Technical details
- Migration: add `option_image_public_id` to `product_variations`. Add a security-definer `seller_order_buyer_names(order_ids uuid[])` that returns `(order_id, full_name)`, filtered to orders with `order_item_statuses.seller_id = auth.uid()` or a matching cart_snapshot seller.
- `cloudinary-sign` edge function: add a `destroy` action with JWT auth. It looks up the listing or variation by id server-side, checks `seller_id = user` and that the stored public_id matches, then calls the signed Cloudinary destroy.
- Files: `CartDrawer.tsx` (geolocation + map preview), `SellerDashboard.tsx`, `RecommendedProducts.tsx` + `useAutoSlide.ts` (overflow-aware), `ProductDetail.tsx` (image priority + Dialog lightbox), `SellerCatalog.tsx` / `SellerImageUpload.tsx` (link/upload tabs, edit mode, safe replace).
- Verify with Playwright on mobile and desktop widths, and check console logs.
