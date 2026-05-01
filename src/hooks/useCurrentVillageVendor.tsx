import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import VillageVendorLayout from "@/components/village/VillageVendorLayout";

interface Vendor {
  id: string; name: string; business_name: string | null; phone: string;
  user_id: string | null; must_change_password: boolean;
}

/** Hook used by every vendor-only page to load the linked vendor row. */
export const useCurrentVillageVendor = () => {
  const { user } = useAuth();
  const [vendor, setVendor] = useState<Vendor | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) { setLoading(false); return; }
    supabase.from("village_vendors").select("*").eq("user_id", user.id).maybeSingle()
      .then(({ data }) => { setVendor(data as Vendor | null); setLoading(false); });
  }, [user]);

  return { vendor, loading, reload: () => {
    if (!user) return;
    supabase.from("village_vendors").select("*").eq("user_id", user.id).maybeSingle()
      .then(({ data }) => setVendor(data as Vendor | null));
  } };
};

/** Wrapper that gates vendor pages and shows a friendly empty state. */
export const VillageVendorGuard = ({ children, title }: { children: (vendor: Vendor) => React.ReactNode; title: string }) => {
  const { vendor, loading } = useCurrentVillageVendor();

  if (loading) return <VillageVendorLayout title={title}><p className="text-sm text-muted-foreground">Loading…</p></VillageVendorLayout>;
  if (!vendor) return (
    <VillageVendorLayout title={title}>
      <p className="text-sm text-destructive">No vendor profile is linked to this account. Please contact the admin.</p>
    </VillageVendorLayout>
  );
  return <VillageVendorLayout title={title} vendorName={`${vendor.business_name || vendor.name} · ${vendor.phone}`}>{children(vendor)}</VillageVendorLayout>;
};
