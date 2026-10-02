import { useState, useEffect } from "react";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { Truck, MapPin, CheckCircle, DollarSign, Eye, ChevronLeft, ChevronRight, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import { motion } from "framer-motion";
import EarningsChart from "@/components/dashboard/EarningsChart";
import { notifyEvent, shortOrderId } from "@/lib/notify";
import DeliveryDetails from "@/components/orders/DeliveryDetails";
import OrderRefundSummary from "@/components/orders/OrderRefundSummary";
import { useOrderRefunds } from "@/hooks/useOrderRefunds";

const statusLabels: Record<string, string> = {
  in_delivery: "In Delivery", delivered: "Delivered", buyer_confirmed: "Buyer Confirmed", cancelled: "Cancelled",
};
const statusColors: Record<string, string> = {
  in_delivery: "bg-purple-100 text-purple-800",
  delivered: "bg-primary/20 text-primary",
  buyer_confirmed: "bg-primary/30 text-primary",
  cancelled: "bg-destructive/10 text-destructive",
};

const DriverDashboard = () => {
  const { user } = useAuth();
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [detailOrder, setDetailOrder] = useState<any>(null);
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 10;
  const [stats, setStats] = useState({ pending: 0, delivered: 0, totalCollected: 0, transportCommission: 0 });
  const detailRefunds = useOrderRefunds(detailOrder?.id);

  const fetchOrders = async () => {
    if (!user) return;
    setLoading(true);

    // Find driver record linked to this user
    const { data: myDriver } = await supabase.from("drivers").select("id").eq("user_id", user.id);
    const driverIds = (myDriver || []).map((d: any) => d.id);

    if (driverIds.length === 0) {
      // Also check by email match
      const { data: profile } = await supabase.from("profiles").select("email").eq("user_id", user.id).single();
      if (profile?.email) {
        const { data: byEmail } = await supabase.from("drivers").select("id").eq("email", profile.email);
        if (byEmail?.length) {
          for (const d of byEmail) {
            await supabase.from("drivers").update({ user_id: user.id }).eq("id", d.id);
            driverIds.push(d.id);
          }
        }
      }
    }

    if (driverIds.length === 0) {
      setOrders([]);
      setStats({ pending: 0, delivered: 0, totalCollected: 0, transportCommission: 0 });
      setLoading(false);
      return;
    }

    const [{ data: allOrders }, { data: profiles }] = await Promise.all([
      supabase.from("orders").select("*").in("driver_id", driverIds).order("created_at", { ascending: false }),
      supabase.from("profiles").select("user_id, full_name, phone"),
    ]);

    const enriched = (allOrders || []).map((o: any) => {
      const buyerProfile = profiles?.find((p: any) => p.user_id === o.user_id);
      return {
        ...o,
        cart_snapshot: Array.isArray(o.cart_snapshot) ? o.cart_snapshot : [],
        buyer_name: buyerProfile?.full_name || "Unknown",
        buyer_phone: buyerProfile?.phone || "—",
      };
    });
    setOrders(enriched);

    setStats({
      pending: enriched.filter(o => o.status === "in_delivery").length,
      delivered: enriched.filter(o => ["delivered", "buyer_confirmed"].includes(o.status)).length,
      totalCollected: enriched.filter(o => ["delivered", "buyer_confirmed"].includes(o.status)).reduce((s: number, o: any) => s + (o.total || 0), 0),
      transportCommission: enriched.filter(o => ["delivered", "buyer_confirmed"].includes(o.status)).reduce((s: number, o: any) => s + (o.transport_fee || 0), 0),
    });
    setLoading(false);
  };

  useEffect(() => { fetchOrders(); }, [user]);

  const handleMarkDelivered = async (order: any) => {
    const { error } = await supabase.from("orders").update({ status: "delivered" }).eq("id", order.id);
    if (error) { toast.error("Failed to update"); return; }
    await notifyEvent({
      event_key: "order.delivered",
      user_ids: [order.user_id],
      variables: { order_short: shortOrderId(order.id) },
      dedup_key: `delivered-${order.id}`,
    });
    toast.success("Order marked as delivered");
    fetchOrders();
    if (detailOrder?.id === order.id) setDetailOrder(null);
  };

  const totalPages = Math.max(1, Math.ceil(orders.length / PAGE_SIZE));
  const paginated = orders.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const statCards = [
    { label: "Pending Deliveries", value: stats.pending, icon: Truck },
    { label: "Delivered", value: stats.delivered, icon: CheckCircle },
    { label: "Total Collected", value: `${stats.totalCollected.toLocaleString()} RWF`, icon: DollarSign },
    { label: "Transport Commission", value: `${stats.transportCommission.toLocaleString()} RWF`, icon: DollarSign },
  ];

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col bg-background">
        <Header />
        <main className="container flex-1 py-8 flex items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Header />
      <main className="container flex-1 py-8">
        <div className="mb-8 flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10">
            <Truck className="h-6 w-6 text-primary" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-foreground">Driver Dashboard</h1>
            <p className="text-sm text-muted-foreground">Your deliveries & earnings</p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 mb-8">
          {statCards.map((stat, i) => (
            <motion.div key={stat.label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="rounded-xl border bg-card p-5 shadow-sm">
              <div className="mb-1 flex items-center gap-2 text-muted-foreground">
                <stat.icon className="h-4 w-4" />
                <span className="text-xs">{stat.label}</span>
              </div>
              <p className="text-xl font-bold text-foreground">{stat.value}</p>
            </motion.div>
          ))}
        </div>

        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full text-sm">
             <thead>
              <tr className="border-b bg-muted/50">
                <th className="px-4 py-3 text-left font-semibold text-foreground">Order</th>
                <th className="px-4 py-3 text-left font-semibold text-foreground">Buyer</th>
                <th className="px-4 py-3 text-left font-semibold text-foreground">Total</th>
                <th className="px-4 py-3 text-left font-semibold text-foreground">Transport Fee</th>
                <th className="px-4 py-3 text-left font-semibold text-foreground">Delivery</th>
                <th className="px-4 py-3 text-left font-semibold text-foreground">Status</th>
                <th className="px-4 py-3 text-right font-semibold text-foreground">Actions</th>
              </tr>
            </thead>
            <tbody>
              {paginated.map(o => (
                <tr key={o.id} className="border-b hover:bg-muted/30 transition-colors">
                  <td className="px-4 py-3 font-mono text-xs">#{o.id.slice(0, 8)}</td>
                  <td className="px-4 py-3">
                    <div>
                      <p className="font-medium text-foreground">{o.buyer_name}</p>
                      <p className="text-xs text-muted-foreground">{o.buyer_phone}</p>
                    </div>
                  </td>
                  <td className="px-4 py-3 font-semibold text-foreground">{o.total?.toLocaleString()} RWF</td>
                  <td className="px-4 py-3 text-primary font-medium">{(o.transport_fee || 0).toLocaleString()} RWF</td>
                  <td className="px-4 py-3 text-muted-foreground text-xs max-w-[150px] truncate" title={o.delivery_address || ""}>
                    {o.delivery_address ? <><MapPin className="inline h-3 w-3 mr-1" />{o.delivery_address.slice(0, 40)}...</> : "—"}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${statusColors[o.status] || "bg-muted text-muted-foreground"}`}>
                      {statusLabels[o.status] || o.status}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setDetailOrder(o)}>
                        <Eye className="h-4 w-4" />
                      </Button>
                      {o.status === "in_delivery" && (
                        <Button size="sm" variant="default" className="h-8 text-xs rounded-xl" onClick={() => handleMarkDelivered(o)}>
                          <CheckCircle className="h-3 w-3 mr-1" /> Delivered
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {paginated.length === 0 && (
                <tr><td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">No deliveries yet. Make sure your account is linked.</td></tr>
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="mt-4 flex items-center justify-between">
            <span className="text-sm text-muted-foreground">Page {page} of {totalPages}</span>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(p => p - 1)}><ChevronLeft className="h-4 w-4" /></Button>
              <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}><ChevronRight className="h-4 w-4" /></Button>
            </div>
          </div>
        )}

        <div className="mt-8">
          <EarningsChart
            orders={orders}
            earningsField="transport_fee"
            earningsLabel="Transport Earnings"
            secondaryField="total"
            secondaryLabel="Order Value"
          />
        </div>
      </main>
      <Footer />

      <Dialog open={!!detailOrder} onOpenChange={() => setDetailOrder(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Delivery #{detailOrder?.id.slice(0, 8)}</DialogTitle>
            <DialogDescription>Transport fee: {(detailOrder?.transport_fee || 0).toLocaleString()} RWF</DialogDescription>
          </DialogHeader>
          {detailOrder && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2 text-sm">
                <div><span className="text-muted-foreground">Total:</span> <span className="font-bold ml-1">{detailOrder.total?.toLocaleString()} RWF</span></div>
                <div><span className="text-muted-foreground">Status:</span> <span className={`ml-1 rounded-full px-2 py-0.5 text-xs font-medium ${statusColors[detailOrder.status]}`}>{statusLabels[detailOrder.status]}</span></div>
              </div>
              {/* Buyer info */}
              <div className="rounded-lg border bg-muted/30 p-3 space-y-1">
                <p className="text-xs font-medium text-muted-foreground">Buyer Information</p>
                <p className="text-sm font-semibold text-foreground">{detailOrder.buyer_name}</p>
                <p className="text-sm text-foreground flex items-center gap-1">
                  <Phone className="h-3 w-3" /> {detailOrder.buyer_phone}
                </p>
              </div>
              <DeliveryDetails
                address={detailOrder.delivery_address}
                order={detailOrder as any}
                description={(detailOrder as any).delivery_description}
                distanceKm={detailOrder.delivery_distance_km}
                defaultExpanded
              />

              <OrderRefundSummary refundInfo={detailRefunds} />

              <h4 className="font-semibold text-foreground">Items</h4>
              <div className="space-y-2 max-h-[250px] overflow-y-auto">
                {detailOrder.cart_snapshot.map((item: any, i: number) => {
                  const refunded = detailRefunds.isRefundedItem(item);
                  const refundAmt = detailRefunds.getRefundAmount(item);
                  return (
                    <div
                      key={i}
                      className={`flex justify-between rounded-lg border p-3 ${
                        refunded ? "border-destructive/40 bg-destructive/5" : ""
                      }`}
                    >
                      <div className="min-w-0">
                        <span className={refunded ? "text-destructive line-through" : "text-foreground"}>
                          {item.product_name} × {item.quantity}
                        </span>
                        {refunded && (
                          <div className="mt-1 inline-block rounded-full bg-destructive/10 px-2 py-0.5 text-[10px] font-semibold text-destructive">
                            Refunded -{refundAmt.toLocaleString()} RWF
                          </div>
                        )}
                      </div>
                      <span className={`font-medium ${refunded ? "text-muted-foreground line-through" : ""}`}>
                        {((item.quantity || 1) * (item.unit_price || 0)).toLocaleString()} RWF
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDetailOrder(null)}>Close</Button>
            {detailOrder?.status === "in_delivery" && (
              <Button onClick={() => handleMarkDelivered(detailOrder)}>
                <CheckCircle className="mr-2 h-4 w-4" /> Mark Delivered
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default DriverDashboard;
