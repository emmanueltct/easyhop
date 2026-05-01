import { Link } from "react-router-dom";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { LogOut, Package, Settings } from "lucide-react";

const VillageVendorDashboard = () => {
  const { user, signOut } = useAuth();
  const [vendor, setVendor] = useState<any>(null);

  useEffect(() => {
    if (!user) return;
    supabase.from("village_vendors").select("*").eq("user_id", user.id).maybeSingle()
      .then(({ data }) => setVendor(data));
  }, [user]);

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="container py-8 max-w-3xl">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold">Vendor Dashboard</h1>
            {vendor && <p className="text-sm text-muted-foreground">{vendor.business_name || vendor.name} · {vendor.phone}</p>}
          </div>
          <Button variant="outline" size="sm" onClick={signOut}>
            <LogOut className="mr-2 h-4 w-4" /> Sign out
          </Button>
        </div>

        {!vendor && (
          <Card className="p-4 mb-4">
            <p className="text-sm text-destructive">
              No vendor profile is linked to this account. Please contact the admin.
            </p>
          </Card>
        )}

        <div className="grid sm:grid-cols-2 gap-3">
          <Card className="p-4">
            <Package className="h-5 w-5 mb-2 text-primary" />
            <h3 className="font-semibold">My orders</h3>
            <p className="text-sm text-muted-foreground mb-3">Coming in next phase: full order management with status updates and daily reports.</p>
            <Button variant="outline" size="sm" asChild><Link to="/village">Browse village</Link></Button>
          </Card>
          <Card className="p-4">
            <Settings className="h-5 w-5 mb-2 text-primary" />
            <h3 className="font-semibold">My products</h3>
            <p className="text-sm text-muted-foreground mb-3">Coming in next phase: pick products you sell and configure prices.</p>
            <Button variant="outline" size="sm" asChild><Link to="/village/vendor/change-password">Change password</Link></Button>
          </Card>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default VillageVendorDashboard;
