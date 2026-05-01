import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";

const VillageMyOrders = () => {
  const { user } = useAuth();
  const [orders, setOrders] = useState<any[]>([]);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data } = await supabase
        .from("village_orders")
        .select("*, village_vendors(name, business_name, phone), village_order_items(*)")
        .eq("buyer_user_id", user.id)
        .order("created_at", { ascending: false });
      setOrders(data || []);
    })();
  }, [user]);

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="container py-8 max-w-3xl">
        <Button asChild variant="outline" size="sm" className="mb-4">
          <Link to="/village"><ArrowLeft className="mr-2 h-4 w-4" /> Back</Link>
        </Button>
        <h1 className="text-2xl font-bold mb-6">My Village Orders</h1>
        <div className="space-y-3">
          {orders.map((o) => (
            <Card key={o.id} className="p-4">
              <div className="flex justify-between items-start">
                <div>
                  <div className="font-semibold">{o.village_vendors?.business_name || o.village_vendors?.name}</div>
                  <div className="text-sm text-muted-foreground">{new Date(o.created_at).toLocaleString()}</div>
                </div>
                <Badge>{o.status}</Badge>
              </div>
              <div className="mt-3 text-sm space-y-1">
                {o.village_order_items?.map((it: any) => (
                  <div key={it.id} className={`flex justify-between ${it.unavailable ? "text-destructive line-through" : ""}`}>
                    <span>{it.quantity} {it.unit} × {it.product_name}</span>
                    <span>{it.total} RWF</span>
                  </div>
                ))}
              </div>
              <div className="mt-3 pt-3 border-t text-sm flex justify-between">
                <span>Total paid</span><span className="font-semibold">{o.total_paid} RWF</span>
              </div>
              {o.refund_amount > 0 && (
                <div className="text-sm flex justify-between text-destructive">
                  <span>Refunded</span><span>{o.refund_amount} RWF</span>
                </div>
              )}
            </Card>
          ))}
          {orders.length === 0 && <p className="text-center text-muted-foreground py-8">No orders yet.</p>}
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default VillageMyOrders;
