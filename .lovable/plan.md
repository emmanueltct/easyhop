

## Fix "Use My Current Location" Delivery System

### Problem
The "Use my current location" feature relies on the browser's Geolocation API, which can fail due to: permission denial, iframe restrictions in the preview environment, or device GPS unavailability. When it fails, the user gets a generic error and is switched to "Add new address" mode with no coordinates — leading to an estimated 5km fallback distance that may be inaccurate.

### Plan

**File: `src/components/cart/CartDrawer.tsx`**

1. **Improve error handling for geolocation** — Show specific error messages (permission denied vs. unavailable vs. timeout) instead of a generic toast.

2. **Add manual coordinate entry fallback** — When GPS fails under "Use my current location", show a small form where the user can manually type latitude and longitude (power users) or just proceed with address text only.

3. **Add retry button** — If GPS fails, show a "Retry" button instead of silently switching modes.

4. **Add GPS timeout** — Set a reasonable timeout (10 seconds) to avoid indefinite spinning.

5. **Fix the "new address" mode GPS button** — The "Pick location from map" button in "new address" mode uses the same `getCurrentLocation` function but doesn't properly set the delivery description. Ensure the description field is kept when GPS resolves an address.

6. **Better distance estimation** — When no GPS coordinates are available (manual address only), allow the user to optionally enter a rough distance estimate instead of always defaulting to 5km.

### Technical Details

- Update `getCurrentLocation` to handle `GeolocationPositionError` codes (1=PERMISSION_DENIED, 2=POSITION_UNAVAILABLE, 3=TIMEOUT)
- Add `timeout: 10000` and `maximumAge: 60000` to geolocation options
- Add a "Could not detect location" state with retry + manual entry options
- Keep the existing Nominatim reverse geocoding but add a fallback when it fails
- No database changes required

