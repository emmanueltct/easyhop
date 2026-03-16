import { useState, useEffect } from "react";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { ClipboardList, Package, CheckCircle, DollarSign, Eye, ChevronLeft, ChevronRight, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { motion } from "framer-motion";

const statusLabels: Record<string, string> = {
  assigned_to_agent: "Assigned", shopping: "Shopping", packed: "Packed",
  in_delivery: "In Delivery", delivered: "Delivered", cancelled: "Cancelled",
};
const statusColors: Record<string, string> = {
  assigned_to_agent: "bg-blue-100 text-blue-800",
  shopping: "bg-primary/10 text-primary",
  packed: "bg-accent/10 text-accent-foreground",
  in_delivery: "bg-purple-100 text-purple-800",
  delivered: "bg-primary/20 text-primary",
  cancelled: "bg-destructive/10 text-destructive",
};

// Agent can only move through: assigned_to_agent -> shopping -> packed
const agentNextStatus: Record<string, string> = {
  assigned_to_agent: "shopping",
  shopping: "packed",
};

const AgentDashboard = () => {
  const { user } = useAuth();
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [detailOrder, setDetailOrder] = useState<any>(null);
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 10;

  const [stats, setStats] = useState({ assigned: 0, completed: 0, todayMoney: 0, todayCommission: 0 });

  const fetchOrders = async () => {
    if (!user) return;
    setLoading(true);
    const { data } = await supabase.from("orders").select("*").eq("assigned_agent_id", user.id).order("created_at", { ascending: false });
    const enriched = (data || []).map((o: any) => ({ ...o, cart_snapshot: Array.isArray(o.cart_snapshot) ? o.cart_snapshot : [] }));
    setOrders(enriched);

    const today = new Date().toISOString().split("T")[0];
    const todayDelivered = enriched.filter(o => o.status === "delivered" && o.updated_at?.startsWith(today));
    setStats({
      assigned: enriched.filter(o => ["assigned_to_agent", "shopping", "packed"].includes(o.status)).length,
      completed: enriched.filter(o => o.status === "delivered").length,
      todayMoney: todayDelivered.reduce((s: number, o: any) => s + (o.total || 0), 0),
      todayCommission: todayDelivered.reduce((s: number, o: any) => s + (o.agent_commission || 0), 0),
    });
    setLoading(false);
  };

  useEffect(() => { fetchOrders(); }, [user]);

  const handleProgressOrder = async (order: any) => {
    const nextStatus = agentNextStatus[order.status];
    if (!nextStatus) { toast.error("Cannot progress this order further"); return; }

    const { error } = await supabase.from("orders").update({ status: nextStatus }).eq("id", order.id);
    if (error) { toast.error("Failed to update"); return; }

    await supabase.from("notifications").insert({
      user_id: order.user_id, title: "Order Update",
      message: `Your order #${order.id.slice(0, 8)} status: ${statusLabels[nextStatus]}`,
    });

    toast.success(`Order moved to ${statusLabels[nextStatus]}`);
    fetchOrders();
    if (detailOrder?.id === order.id) setDetailOrder(null);
  };

  const activeOrders = orders.filter(o => ["assigned_to_agent", "shopping", "packed"].includes(o.status));
  const completedOrders = orders.filter(o => ["delivered", "in_delivery", "cancelled"].includes(o.status));
  const allOrders = [...activeOrders, ...completedOrders];

  const totalPages = Math.max(1, Math.ceil(allOrders.length / PAGE_SIZE));
  const paginated = allOrders.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const statCards = [
    { label: "Active Orders", value: stats.assigned, icon: ClipboardList },
    { label: "Completed", value: stats.completed, icon: CheckCircle },
    { label: "Today's Money Handled", value: `${stats.todayMoney.toLocaleString()} RWF`, icon: DollarSign },
    { label: "Today's Commission", value: `${stats.todayCommission.toLocaleString()} RWF`, icon: DollarSign },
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
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-accent/20">
            <ClipboardList className="h-6 w-6 text-accent-foreground" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-foreground">Agent Dashboard</h1>
            <p className="text-sm text-muted-foreground">Process assigned orders</p>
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

        {/* Active order at top */}
        {activeOrders.length > 0 && (
          <div className="mb-6">
            <h2 className="text-lg font-semibold text-foreground mb-3">Current Order</h2>
            {activeOrders.slice(0, 1).map(o => (
              <div key={o.id} className="rounded-xl border-2 border-primary/30 bg-primary/5 p-6">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <p className="font-mono text-sm text-muted-foreground">#{o.id.slice(0, 8)}</p>
                    <p className="text-lg font-bold text-foreground">{o.total?.toLocaleString()} RWF</p>
                  </div>
                  <span className={`rounded-full px-3 py-1 text-sm font-medium ${statusColors[o.status]}`}>
                    {statusLabels[o.status]}
                  </span>
                </div>
                <div className="space-y-2 mb-4">
                  {o.cart_snapshot.map((item: any, i: number) => (
                    <div key={i} className="flex justify-between text-sm">
                      <span className="text-foreground">{item.product_name} × {item.quantity}</span>
                      <span className="font-medium">{((item.quantity || 1) * (item.unit_price || 0)).toLocaleString()} RWF</span>
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-between">
                  <p className="text-sm text-muted-foreground">Commission: <span className="font-bold text-primary">{(o.agent_commission || 0).toLocaleString()} RWF</span></p>
                  {agentNextStatus[o.status] && (
                    <Button onClick={() => handleProgressOrder(o)} className="rounded-xl">
                      Move to {statusLabels[agentNextStatus[o.status]]} <ArrowRight className="ml-2 h-4 w-4" />
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        <h2 className="text-lg font-semibold text-foreground mb-3">All Orders</h2>
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/50">
                <th className="px-4 py-3 text-left font-semibold text-foreground">Order</th>
                <th className="px-4 py-3 text-left font-semibold text-foreground">Total</th>
                <th className="px-4 py-3 text-left font-semibold text-foreground">Commission</th>
                <th className="px-4 py-3 text-left font-semibold text-foreground">Status</th>
                <th className="px-4 py-3 text-left font-semibold text-foreground">Date</th>
                <th className="px-4 py-3 text-right font-semibold text-foreground">Actions</th>
              </tr>
            </thead>
            <tbody>
              {paginated.map(o => (
                <tr key={o.id} className="border-b hover:bg-muted/30 transition-colors">
                  <td className="px-4 py-3 font-mono text-xs">#{o.id.slice(0, 8)}</td>
                  <td className="px-4 py-3 font-semibold text-foreground">{o.total?.toLocaleString()} RWF</td>
                  <td className="px-4 py-3 text-primary font-medium">{(o.agent_commission || 0).toLocaleString()} RWF</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${statusColors[o.status] || "bg-muted text-muted-foreground"}`}>
                      {statusLabels[o.status] || o.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{new Date(o.created_at).toLocaleDateString()}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setDetailOrder(o)}>
                        <Eye className="h-4 w-4" />
                      </Button>
                      {agentNextStatus[o.status] && (
                        <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => handleProgressOrder(o)}>
                          <ArrowRight className="h-3 w-3 mr-1" /> {statusLabels[agentNextStatus[o.status]]}
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {paginated.length === 0 && (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">No orders assigned to you</td></tr>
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
      </main>
      <Footer />

      {/* Detail Dialog */}
      <Dialog open={!!detailOrder} onOpenChange={() => setDetailOrder(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Order #{detailOrder?.id.slice(0, 8)}</DialogTitle>
            <DialogDescription>Commission: {(detailOrder?.agent_commission || 0).toLocaleString()} RWF</DialogDescription>
          </DialogHeader>
          {detailOrder && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2 text-sm">
                <div><span className="text-muted-foreground">Total:</span> <span className="font-bold ml-1">{detailOrder.total?.toLocaleString()} RWF</span></div>
                <div><span className="text-muted-foreground">Status:</span> <span className={`ml-1 rounded-full px-2 py-0.5 text-xs font-medium ${statusColors[detailOrder.status]}`}>{statusLabels[detailOrder.status]}</span></div>
              </div>
              <h4 className="font-semibold text-foreground">Shopping List</h4>
              <div className="space-y-2 max-h-[250px] overflow-y-auto">
                {detailOrder.cart_snapshot.map((item: any, i: number) => (
                  <div key={i} className="flex justify-between rounded-lg border p-3">
                    <div>
                      <p className="font-medium text-foreground">{item.product_name}</p>
                      <p className="text-xs text-muted-foreground">{item.quantity} × {item.unit_quantity} {item.unit} @ {item.unit_price?.toLocaleString()} RWF</p>
                    </div>
                    <span className="font-semibold">{((item.quantity || 1) * (item.unit_price || 0)).toLocaleString()} RWF</span>
                  </div>
                ))}
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDetailOrder(null)}>Close</Button>
            {detailOrder && agentNextStatus[detailOrder.status] && (
              <Button onClick={() => handleProgressOrder(detailOrder)}>
                <ArrowRight className="mr-2 h-4 w-4" /> Move to {statusLabels[agentNextStatus[detailOrder.status]]}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AgentDashboard;
