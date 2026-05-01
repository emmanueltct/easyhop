import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ArrowLeft, Phone, Store } from "lucide-react";

const VillageVendors = () => {
  const [params] = useSearchParams();
  const areaId = params.get("area");
  const [vendors, setVendors] = useState<any[]>([]);
  const [areaName, setAreaName] = useState("");

  useEffect(() => {
    if (!areaId) return;
    supabase.from("village_business_areas").select("name").eq("id", areaId).maybeSingle().then(({ data }) => setAreaName(data?.name || ""));
    supabase.from("village_vendors").select("*").eq("business_area_id", areaId).eq("blocked", false).order("name").then(({ data }) => setVendors(data || []));
  }, [areaId]);

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="container py-8 max-w-3xl">
        <Button asChild variant="outline" size="sm" className="mb-4">
          <Link to="/village"><ArrowLeft className="mr-2 h-4 w-4" /> Back</Link>
        </Button>
        <h1 className="text-2xl font-bold mb-1">Vendors in {areaName}</h1>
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
      </main>
      <Footer />
    </div>
  );
};

export default VillageVendors;
