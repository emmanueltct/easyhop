import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/contexts/AuthContext";
import VillageBuyerLayout from "@/components/village/VillageBuyerLayout";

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
    <VillageBuyerLayout title="My Village Orders" back={{ to: "/village", label: "Home" }}>
      <div className="mb-3 flex justify-end">
        <Button asChild variant="outline" size="sm"><Link to="/village/my-reports">View full purchase report</Link></Button>
      </div>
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
                <div key={it.id}>
                  <div className={`flex justify-between ${it.unavailable ? "text-destructive line-through" : ""}`}>
                    <span>{it.quantity} {it.unit} × {it.product_name}</span>
                    <span>{it.total} RWF</span>
                  </div>
                  {it.unavailable && (
                    <div className="text-xs text-destructive flex justify-between">
                      <span>↳ Refunded{it.comment ? ` — ${it.comment}` : ""}</span>
                      <span>−{it.refund_amount || 0} RWF</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
            <div className="mt-3 pt-3 border-t text-sm flex justify-between">
              <span>Total paid</span><span className="font-semibold">{o.total_paid} RWF</span>
            </div>
            {o.refund_amount > 0 && (
              <>
                <div className="text-sm flex justify-between text-destructive">
                  <span>Total refunded</span><span>−{o.refund_amount} RWF</span>
                </div>
                <div className="text-sm flex justify-between font-semibold border-t pt-1">
                  <span>Net paid</span><span>{(o.total_paid || 0) - (o.refund_amount || 0)} RWF</span>
                </div>
              </>
            )}
          </Card>
        ))}
        {orders.length === 0 && (
          <p className="text-center text-muted-foreground py-8">
            No orders yet. <Link to="/village" className="text-primary underline">Start shopping</Link>
          </p>
        )}
      </div>
    </VillageBuyerLayout>
  );
};

export default VillageMyOrders;
