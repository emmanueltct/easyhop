import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ShoppingBag, TrendingUp, Wallet, AlertCircle } from "lucide-react";
import { VillageVendorGuard } from "@/hooks/useCurrentVillageVendor";

const VillageVendorDashboard = () => {
  return (
    <VillageVendorGuard title="Vendor Dashboard">
      {(vendor) => <Inner vendorId={vendor.id} mustChange={vendor.must_change_password} />}
    </VillageVendorGuard>
  );
};

const Inner = ({ vendorId, mustChange }: { vendorId: string; mustChange: boolean }) => {
  const [stats, setStats] = useState({ orders: 0, sales: 0, commission: 0, pending: 0 });

  useEffect(() => {
    (async () => {
      const today = new Date(); today.setHours(0, 0, 0, 0);
      const { data } = await supabase
        .from("village_orders")
        .select("subtotal, commission, status, commission_payer")
        .eq("vendor_id", vendorId)
        .gte("created_at", today.toISOString());
      const orders = data || [];
      const sales = orders.reduce((s, o: any) => s + (o.subtotal || 0), 0);
      const commission = orders.reduce((s, o: any) => s + (o.commission || 0), 0);
      const pending = orders.filter((o: any) => o.status === "pending" || o.status === "processing").length;
      setStats({ orders: orders.length, sales, commission, pending });
    })();
  }, [vendorId]);

  return (
    <div className="space-y-4">
      {mustChange && (
        <Card className="p-4 border-amber-500 bg-amber-50 dark:bg-amber-950/20">
          <div className="flex items-start gap-3">
            <AlertCircle className="h-5 w-5 text-amber-600 mt-0.5" />
            <div className="flex-1">
              <p className="font-medium">Please change your password</p>
              <p className="text-sm text-muted-foreground">You're using the default password. Change it now to secure your account.</p>
            </div>
            <Button asChild size="sm"><Link to="/village/vendor/change-password">Change</Link></Button>
          </div>
        </Card>
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard icon={ShoppingBag} label="Orders today" value={stats.orders} />
        <StatCard icon={TrendingUp} label="Sales today" value={`${stats.sales.toLocaleString()} RWF`} />
        <StatCard icon={Wallet} label="Commission today" value={`${stats.commission.toLocaleString()} RWF`} />
        <StatCard icon={AlertCircle} label="Pending orders" value={stats.pending} />
      </div>

      <Card className="p-4">
        <h3 className="font-semibold mb-2">Quick links</h3>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline"><Link to="/village/vendor/orders">View orders</Link></Button>
          <Button asChild variant="outline"><Link to="/village/vendor/products">Manage products</Link></Button>
          <Button asChild variant="outline"><Link to="/village/vendor/reports">Reports</Link></Button>
        </div>
        <p className="text-xs text-muted-foreground mt-3">
          Pricing &amp; transport rules are managed by the admin. Contact support to update them.
        </p>
      </Card>
    </div>
  );
};

const StatCard = ({ icon: Icon, label, value }: any) => (
  <Card className="p-4">
    <Icon className="h-5 w-5 text-primary mb-2" />
    <p className="text-xs text-muted-foreground">{label}</p>
    <p className="text-lg font-bold">{value}</p>
  </Card>
);

export default VillageVendorDashboard;
