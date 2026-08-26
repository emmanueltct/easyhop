REVOKE SELECT ON public.village_vendors FROM anon;
GRANT SELECT (
  id, business_area_id, name, business_name, phone, commission_percent, blocked,
  created_at, updated_at, must_change_password, transport_mode, transport_fixed_amount,
  transport_free_above, transport_rules, commission_mode, commission_payer,
  commission_fixed_amount, commission_rules, commission_buyer_share, commission_vendor_share
) ON public.village_vendors TO anon;