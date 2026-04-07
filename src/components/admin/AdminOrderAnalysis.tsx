import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Search, ChevronLeft, ChevronRight, PieChart } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

const PAGE_SIZE = 10;

export default function AdminOrderAnalysis() {
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const fetch = async () => {
      setLoading(true);
      const [{ data: ordersData }, { data: profiles }, { data: drivers }] = await Promise.all([
        supabase.from("orders").select("*").in("status", ["in_delivery", "delivered", "buyer_confirmed"]).order("created_at", { ascending: false }),
        supabase.from("profiles").select("user_id, full_name, phone"),
        supabase.from("drivers").select("id, name, phone"),
      ]);
      
      const profileMap: Record<string, any> = {};
      (profiles || []).forEach((p: any) => { profileMap[p.user_id] = p; });
      const driverMap: Record<string, any> = {};
      (drivers || []).forEach((d: any) => { driverMap[d.id] = d; });

      setOrders((ordersData || []).map((o: any) => {
        const buyer = profileMap[o.user_id];
        const agent = o.assigned_agent_id ? profileMap[o.assigned_agent_id] : null;
        const driver = o.driver_id ? driverMap[o.driver_id] : null;
        const itemsTotal = Array.isArray(o.cart_snapshot)
          ? o.cart_snapshot.reduce((s: number, i: any) => s + (i.unit_price || 0) * (i.quantity || 1), 0)
          : 0;
        const systemCommission = o.platform_fee - (o.agent_commission || 0);
        return {
          ...o,
          buyer_name: buyer?.full_name || "Unknown",
          buyer_phone: buyer?.phone || "",
          agent_name: agent?.full_name || "—",
          agent_phone: agent?.phone || "",
          driver_name: driver?.name || "—",
          driver_phone: driver?.phone || "",
          items_total: itemsTotal,
          seller_revenue: itemsTotal,
          system_commission: Math.max(0, systemCommission),
        };
      }));
      setLoading(false);
    };
    fetch();
  }, []);

  const filtered = orders.filter(o => {
    if (!search) return true;
    const s = search.toLowerCase();
    return o.buyer_name.toLowerCase().includes(s) || o.id.includes(s);
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  // Summary
  const totals = filtered.reduce((acc, o) => ({
    revenue: acc.revenue + o.total,
    seller: acc.seller + o.seller_revenue,
    agent: acc.agent + (o.agent_commission || 0),
    transport: acc.transport + (o.transport_fee || 0),
    system: acc.system + o.system_commission,
    platform: acc.platform + (o.platform_fee || 0),
  }), { revenue: 0, seller: 0, agent: 0, transport: 0, system: 0, platform: 0 });

  if (loading) return <div className="flex justify-center py-20"><div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" /></div>;

  return (
    <div>
      <div className="mb-4">
        <h2 className="text-lg font-bold text-foreground">Order Financial Analysis</h2>
        <p className="text-sm text-muted-foreground">Per-order revenue distribution breakdown</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5 mb-6">
        {[
          { label: "Total Revenue", value: totals.revenue, color: "text-primary" },
          { label: "Seller Revenue", value: totals.seller, color: "text-foreground" },
          { label: "Agent Commissions", value: totals.agent, color: "text-accent-foreground" },
          { label: "Transport Fees", value: totals.transport, color: "text-muted-foreground" },
          { label: "System Commission", value: totals.system, color: "text-primary" },
        ].map((s, i) => (
          <motion.div key={s.label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="rounded-xl border bg-card p-4 shadow-sm">
            <p className="text-xs text-muted-foreground">{s.label}</p>
            <p className={`text-lg font-bold ${s.color}`}>{s.value.toLocaleString()} RWF</p>
          </motion.div>
        ))}
      </div>

      <div className="mb-4">
        <div className="relative max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} placeholder="Search orders..." className="pl-10" />
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/50">
              <th className="px-3 py-3 text-left font-semibold text-foreground">Order</th>
              <th className="px-3 py-3 text-left font-semibold text-foreground">Buyer</th>
              <th className="px-3 py-3 text-left font-semibold text-foreground">Total</th>
              <th className="px-3 py-3 text-left font-semibold text-foreground">Seller Rev.</th>
              <th className="px-3 py-3 text-left font-semibold text-foreground">Agent</th>
              <th className="px-3 py-3 text-left font-semibold text-foreground">Driver</th>
              <th className="px-3 py-3 text-left font-semibold text-foreground">Transport</th>
              <th className="px-3 py-3 text-left font-semibold text-foreground">System</th>
            </tr>
          </thead>
          <tbody>
            <AnimatePresence>
              {paginated.map(o => (
                <motion.tr key={o.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="border-b hover:bg-muted/30 transition-colors">
                  <td className="px-3 py-3 font-mono text-xs">#{o.id.slice(0, 8)}</td>
                  <td className="px-3 py-3">
                    <p className="font-medium text-foreground">{o.buyer_name}</p>
                    <p className="text-xs text-muted-foreground">{o.buyer_phone}</p>
                  </td>
                  <td className="px-3 py-3 font-bold text-foreground">{o.total.toLocaleString()}</td>
                  <td className="px-3 py-3 text-foreground">{o.seller_revenue.toLocaleString()}</td>
                  <td className="px-3 py-3">
                    <p className="text-foreground">{(o.agent_commission || 0).toLocaleString()}</p>
                    <p className="text-xs text-muted-foreground">{o.agent_name}</p>
                  </td>
                  <td className="px-3 py-3">
                    <p className="text-xs text-muted-foreground">{o.driver_name}</p>
                    <p className="text-xs text-muted-foreground">{o.driver_phone}</p>
                  </td>
                  <td className="px-3 py-3 text-foreground">{(o.transport_fee || 0).toLocaleString()}</td>
                  <td className="px-3 py-3 text-primary font-semibold">{o.system_commission.toLocaleString()}</td>
                </motion.tr>
              ))}
            </AnimatePresence>
            {paginated.length === 0 && (
              <tr><td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">
                <PieChart className="mx-auto h-10 w-10 opacity-20 mb-2" />
                No completed orders for analysis
              </td></tr>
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
    </div>
  );
}
