
- Delivery distance comes only from the `maps` function (Google Routes), saved in `delivery_quotes`; the orders insert trigger re-derives distance, delivery fee and extra fees from it. Why: customers cannot tamper with fees.
- Seller photos go to Cloudinary via signed uploads from `cloudinary-sign`; only the URL is stored on the listing. Why: keeps large files out of the database.
