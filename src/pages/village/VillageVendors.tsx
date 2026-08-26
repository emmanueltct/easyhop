import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Phone, Store } from "lucide-react";
import VillageBuyerLayout from "@/components/village/VillageBuyerLayout";

const VillageVendors = () => {
  const [params] = useSearchParams();
  const areaId = params.get("area");
  const [vendors, setVendors] = useState<any[]>([]);
  const [areaName, setAreaName] = useState("");

  useEffect(() => {
    if (!areaId) return;
    supabase.from("village_business_areas").select("name").eq("id", areaId).maybeSingle().then(({ data }) => setAreaName(data?.name || ""));
    supabase.from("village_vendors").select("id,business_area_id,name,business_name,phone,commission_percent,blocked,created_at,updated_at,transport_mode,transport_fixed_amount,transport_free_above,transport_rules,commission_mode,commission_payer,commission_fixed_amount,commission_rules,commission_buyer_share,commission_vendor_share").eq("business_area_id", areaId).eq("blocked", false).order("name").then(({ data }) => setVendors(data || []));
  }, [areaId]);

  return (
    <VillageBuyerLayout back={{ to: "/village", label: "Change area" }} title={`Vendors in ${areaName || "this area"}`}>
      <p className="text-muted-foreground mb-6">{vendors.length} vendor(s) available</p>
      <div className="grid gap-3">
        {vendors.map((v) => (
          <Link key={v.id} to={`/village/vendors/${v.id}`}>
            <Card className="p-4 hover:bg-accent/30 transition">
              <div className="flex items-start gap-3">
                <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center">
                  <Store className="h-6 w-6 text-primary" />
                </div>
                <div className="flex-1">
                  <div className="font-semibold">{v.business_name || v.name}</div>
                  {v.business_name && <div className="text-sm text-muted-foreground">{v.name}</div>}
                  <div className="text-sm text-muted-foreground flex items-center gap-1 mt-1">
                    <Phone className="h-3 w-3" /> {v.phone}
                  </div>
                </div>
              </div>
            </Card>
          </Link>
        ))}
        {vendors.length === 0 && <p className="text-center text-muted-foreground py-8">No vendors in this area yet.</p>}
      </div>
    </VillageBuyerLayout>
  );
};

export default VillageVendors;
