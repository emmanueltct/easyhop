import { useState, useEffect, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Calendar, TrendingUp, DollarSign, Percent, ShoppingCart, Eye, Search, ChevronLeft, ChevronRight } from "lucide-react";
import { motion } from "framer-motion";

type DateRange = "7d" | "30d" | "90d" | "custom";
const PAGE_SIZE = 15;
const commissionStatuses = ["in_delivery", "delivered", "buyer_confirmed"];

export default function AdminCommissionDashboard() {
  const [orders, setOrders] = useState<any[]>([]);
  const [fees, setFees] = useState<any>(null);
  const [profiles, setProfiles] = useState<Record<string, string>>({});
  const [markets, setMarkets] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState<DateRange>("30d");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [searchQ, setSearchQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [marketFilter, setMarketFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [detailOrder, setDetailOrder] = useState<any>(null);
  const [detailRefunds, setDetailRefunds] = useState<any[]>([]);

  useEffect(() => {
    const fetch = async () => {
      const [{ data: ordersData }, { data: feesData }, { data: marketsData }] = await Promise.all([
        supabase.from("orders").select("*").order("created_at", { ascending: false }),
        supabase.from("platform_fees").select("*").limit(1).single(),
        supabase.from("markets").select("id, name"),
      ]);
      setOrders(ordersData || []);
      setFees(feesData);
      const mMap: Record<string, string> = {};
      (marketsData || []).forEach((m: any) => { mMap[m.id] = m.name; });
      setMarkets(mMap);

      // Fetch buyer/agent names
      const userIds = [...new Set((ordersData || []).flatMap((o: any) => [o.user_id, o.assigned_agent_id].filter(Boolean)))];
      if (userIds.length > 0) {
        const { data: profs } = await supabase.from("profiles").select("user_id, full_name").in("user_id", userIds);
        const pMap: Record<string, string> = {};
        (profs || []).forEach((p: any) => { pMap[p.user_id] = p.full_name || "Unknown"; });
        setProfiles(pMap);
      }
      setLoading(false);
    };
    fetch();
  }, []);

  const { filtered, totalCommission, totalRevenue, totalAgentComm, totalPlatformComm, chartData } = useMemo(() => {
    const now = new Date();
    let from: Date;
    let to = new Date(now);
    if (range === "custom" && customFrom && customTo) {
      from = new Date(customFrom); to = new Date(customTo); to.setHours(23, 59, 59);
    } else {
      const days = range === "7d" ? 7 : range === "90d" ? 90 : 30;
      from = new Date(now); from.setDate(from.getDate() - days);
    }

    const filtered = orders.filter(o => {
      const d = new Date(o.created_at);
      if (d < from || d > to) return false;
      if (!commissionStatuses.includes(o.status) && statusFilter === "all") return false;
      if (statusFilter !== "all" && o.status !== statusFilter) return false;
      if (marketFilter !== "all" && o.market_id !== marketFilter) return false;
      if (searchQ) {
        const s = searchQ.toLowerCase();
        const buyerName = profiles[o.user_id] || "";
        if (!o.id.includes(s) && !buyerName.toLowerCase().includes(s)) return false;
      }
      return true;
    });

    const totalCommission = filtered.reduce((s, o) => s + (o.platform_fee || 0), 0);
    const totalRevenue = filtered.reduce((s, o) => s + (o.total || 0), 0);
    const totalAgentComm = filtered.reduce((s, o) => s + (o.agent_commission || 0), 0);
    const totalPlatformComm = totalCommission - totalAgentComm;

    const dayMap: Record<string, { commission: number; agent: number; platform: number }> = {};
    for (const o of filtered) {
      const key = o.created_at.split("T")[0];
      if (!dayMap[key]) dayMap[key] = { commission: 0, agent: 0, platform: 0 };
      dayMap[key].commission += o.platform_fee || 0;
      dayMap[key].agent += o.agent_commission || 0;
      dayMap[key].platform += (o.platform_fee || 0) - (o.agent_commission || 0);
    }
    const chartData = Object.entries(dayMap).sort(([a], [b]) => a.localeCompare(b)).map(([date, v]) => ({
      date: new Date(date).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      "Total Commission": v.commission,
      "Agent Share": v.agent,
      "Platform Share": v.platform,
    }));

    return { filtered, totalCommission, totalRevenue, totalAgentComm, totalPlatformComm, chartData };
  }, [orders, range, customFrom, customTo, searchQ, statusFilter, marketFilter, profiles]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const openDetail = async (order: any) => {
    setDetailOrder(order);
    const { data } = await supabase.from("refund_items").select("*").eq("refund_id", order.id);
    // Try getting refund items via order
    const { data: refunds } = await supabase.from("refunds").select("*, refund_items(*)").eq("order_id", order.id);
    setDetailRefunds(refunds || []);
  };

  const ranges: { key: DateRange; label: string }[] = [
    { key: "7d", label: "7 Days" }, { key: "30d", label: "30 Days" },
    { key: "90d", label: "90 Days" }, { key: "custom", label: "Custom" },
  ];

  if (loading) return <div className="flex items-center justify-center py-20"><div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" /></div>;

  const commissionPercent = fees ? Number(fees.client_fee_percent || 0) + Number(fees.seller_fee_percent || 0) : 0;

  return (
    <div className="space-y-6">
      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <TrendingUp className="h-5 w-5 text-primary" />
          <h3 className="font-semibold text-foreground">Order-Based Commission Reports</h3>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {ranges.map(r => (
            <Button key={r.key} size="sm" variant={range === r.key ? "default" : "outline"} onClick={() => { setRange(r.key); setPage(1); }} className="text-xs h-8 rounded-lg">{r.label}</Button>
          ))}
        </div>
      </div>

      {range === "custom" && (
        <div className="flex gap-2 items-center flex-wrap">
          <Calendar className="h-4 w-4 text-muted-foreground" />
          <Input type="date" value={customFrom} onChange={e => setCustomFrom(e.target.value)} className="w-auto h-8 text-xs" />
          <span className="text-muted-foreground text-xs">to</span>
          <Input type="date" value={customTo} onChange={e => setCustomTo(e.target.value)} className="w-auto h-8 text-xs" />
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-[180px] flex-1 max-w-xs">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={searchQ} onChange={e => { setSearchQ(e.target.value); setPage(1); }} placeholder="Order ID or buyer..." className="pl-10 h-9" />
        </div>
        <Select value={statusFilter} onValueChange={v => { setStatusFilter(v); setPage(1); }}>
          <SelectTrigger className="w-[140px] h-9"><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Qualifying</SelectItem>
            <SelectItem value="in_delivery">In Delivery</SelectItem>
            <SelectItem value="delivered">Delivered</SelectItem>
            <SelectItem value="buyer_confirmed">Confirmed</SelectItem>
          </SelectContent>
        </Select>
        <Select value={marketFilter} onValueChange={v => { setMarketFilter(v); setPage(1); }}>
          <SelectTrigger className="w-[160px] h-9"><SelectValue placeholder="Market" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Markets</SelectItem>
            {Object.entries(markets).map(([id, name]) => (
              <SelectItem key={id} value={id}>{name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Stat cards */}
      <div className="grid gap-4 grid-cols-2 sm:grid-cols-5">
        {[
          { label: "Commission Rate", value: `${commissionPercent}%`, icon: Percent },
          { label: "Total Order Amount", value: `${totalRevenue.toLocaleString()} RWF`, icon: ShoppingCart },
          { label: "Total Commission", value: `${totalCommission.toLocaleString()} RWF`, icon: DollarSign },
          { label: "Agent Commission", value: `${totalAgentComm.toLocaleString()} RWF`, icon: DollarSign },
          { label: "Platform Commission", value: `${totalPlatformComm.toLocaleString()} RWF`, icon: TrendingUp },
        ].map((stat, i) => (
          <motion.div key={stat.label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="rounded-xl border bg-card p-4 shadow-sm">
            <div className="mb-1 flex items-center gap-2 text-muted-foreground">
              <stat.icon className="h-4 w-4 text-primary" />
              <span className="text-xs">{stat.label}</span>
            </div>
            <p className="text-lg font-bold text-foreground">{stat.value}</p>
          </motion.div>
        ))}
      </div>

      {/* Chart */}
      <div className="rounded-xl border bg-card p-5 shadow-sm">
        <h4 className="font-medium text-foreground mb-3">Commission Over Time</h4>
        <div className="h-[250px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="date" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} />
              <YAxis tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} />
              <Tooltip contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "8px", fontSize: "12px", color: "hsl(var(--foreground))" }} formatter={(value: number) => [`${value.toLocaleString()} RWF`]} />
              <Legend wrapperStyle={{ fontSize: "11px" }} />
              <Bar dataKey="Agent Share" fill="hsl(var(--accent))" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Platform Share" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Order table */}
      <div className="rounded-xl border bg-card p-5 shadow-sm">
        <h4 className="font-medium text-foreground mb-3">Commission Per Order</h4>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/50">
                <th className="px-3 py-2 text-left font-semibold text-foreground">Order</th>
                <th className="px-3 py-2 text-left font-semibold text-foreground">Buyer</th>
                <th className="px-3 py-2 text-left font-semibold text-foreground">Total</th>
                <th className="px-3 py-2 text-left font-semibold text-foreground">Commission</th>
                <th className="px-3 py-2 text-left font-semibold text-foreground">Agent</th>
                <th className="px-3 py-2 text-left font-semibold text-foreground">Platform</th>
                <th className="px-3 py-2 text-left font-semibold text-foreground">Date</th>
                <th className="px-3 py-2 text-left font-semibold text-foreground">Status</th>
                <th className="px-3 py-2 text-right font-semibold text-foreground"></th>
              </tr>
            </thead>
            <tbody>
              {paginated.map(o => (
                <tr key={o.id} className="border-b hover:bg-muted/30">
                  <td className="px-3 py-2 font-mono text-xs">#{o.id.slice(0, 8)}</td>
                  <td className="px-3 py-2 text-foreground">{profiles[o.user_id] || "—"}</td>
                  <td className="px-3 py-2 font-semibold">{(o.total || 0).toLocaleString()}</td>
                  <td className="px-3 py-2 text-primary font-semibold">{(o.platform_fee || 0).toLocaleString()}</td>
                  <td className="px-3 py-2 text-muted-foreground">{(o.agent_commission || 0).toLocaleString()}</td>
                  <td className="px-3 py-2 text-muted-foreground">{((o.platform_fee || 0) - (o.agent_commission || 0)).toLocaleString()}</td>
                  <td className="px-3 py-2 text-muted-foreground">{new Date(o.created_at).toLocaleDateString()}</td>
                  <td className="px-3 py-2"><span className="rounded-full px-2 py-0.5 text-xs font-medium bg-primary/10 text-primary capitalize">{o.status.replace(/_/g, " ")}</span></td>
                  <td className="px-3 py-2 text-right">
                    <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => openDetail(o)}><Eye className="h-4 w-4" /></Button>
                  </td>
                </tr>
              ))}
              {paginated.length === 0 && <tr><td colSpan={9} className="px-3 py-8 text-center text-muted-foreground">No orders in this period</td></tr>}
            </tbody>
          </table>
        </div>
        {totalPages > 1 && (
          <div className="mt-3 flex items-center justify-between">
            <span className="text-xs text-muted-foreground">Page {page} of {totalPages}</span>
            <div className="flex gap-1">
              <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(p => p - 1)}><ChevronLeft className="h-4 w-4" /></Button>
              <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}><ChevronRight className="h-4 w-4" /></Button>
            </div>
          </div>
        )}
      </div>

      {/* Detail Dialog */}
      <Dialog open={!!detailOrder} onOpenChange={() => setDetailOrder(null)}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Order #{detailOrder?.id.slice(0, 8)} — Commission Detail</DialogTitle></DialogHeader>
          {detailOrder && (
            <div className="space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-2">
                <div><span className="text-muted-foreground">Buyer:</span> <span className="ml-1 font-medium">{profiles[detailOrder.user_id] || "—"}</span></div>
                <div><span className="text-muted-foreground">Agent:</span> <span className="ml-1">{profiles[detailOrder.assigned_agent_id] || "—"}</span></div>
                <div><span className="text-muted-foreground">Total:</span> <span className="ml-1 font-bold">{(detailOrder.total || 0).toLocaleString()} RWF</span></div>
                <div><span className="text-muted-foreground">Commission:</span> <span className="ml-1 text-primary font-bold">{(detailOrder.platform_fee || 0).toLocaleString()} RWF</span></div>
                <div><span className="text-muted-foreground">Agent Share:</span> <span className="ml-1">{(detailOrder.agent_commission || 0).toLocaleString()} RWF</span></div>
                <div><span className="text-muted-foreground">Platform Share:</span> <span className="ml-1">{((detailOrder.platform_fee || 0) - (detailOrder.agent_commission || 0)).toLocaleString()} RWF</span></div>
                <div><span className="text-muted-foreground">Transport:</span> <span className="ml-1">{(detailOrder.transport_fee || 0).toLocaleString()} RWF</span></div>
                {(detailOrder.distance_cost > 0 || detailOrder.quantity_fee > 0) && (
                  <div className="col-span-2 text-xs text-muted-foreground">
                    Distance: {(detailOrder.distance_cost || 0).toLocaleString()} + Quantity: {(detailOrder.quantity_fee || 0).toLocaleString()}
                  </div>
                )}
              </div>

              {/* Commission snapshot */}
              {detailOrder.commission_snapshot && Object.keys(detailOrder.commission_snapshot).length > 0 && (
                <div>
                  <h4 className="font-semibold text-foreground mb-1">Commission Snapshot</h4>
                  <pre className="text-xs bg-muted p-2 rounded-lg overflow-x-auto">{JSON.stringify(detailOrder.commission_snapshot, null, 2)}</pre>
                </div>
              )}

              {/* Products */}
              <div>
                <h4 className="font-semibold text-foreground mb-2">Products</h4>
                <div className="space-y-2">
                  {(Array.isArray(detailOrder.cart_snapshot) ? detailOrder.cart_snapshot : []).map((item: any, i: number) => {
                    const itemTotal = (item.quantity || 1) * (item.unit_price || 0);
                    const commRate = detailOrder.total > 0 ? (detailOrder.platform_fee || 0) / detailOrder.total : 0;
                    return (
                      <div key={i} className="flex justify-between rounded-lg border p-3">
                        <div>
                          <p className="font-medium text-foreground">{item.product_name}</p>
                          <p className="text-xs text-muted-foreground">{item.quantity} × {item.unit_price?.toLocaleString()} RWF</p>
                        </div>
                        <div className="text-right">
                          <p className="font-semibold">{itemTotal.toLocaleString()}</p>
                          <p className="text-xs text-primary">~{Math.round(itemTotal * commRate).toLocaleString()} comm.</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Refunds */}
              {detailRefunds.length > 0 && (
                <div>
                  <h4 className="font-semibold text-foreground mb-2">Refunds</h4>
                  {detailRefunds.map((r: any) => (
                    <div key={r.id} className="rounded-lg border border-destructive/20 p-3 space-y-1">
                      <div className="flex justify-between">
                        <span className="text-destructive font-medium">{r.total_refund_amount?.toLocaleString()} RWF</span>
                        <span className="text-xs capitalize">{r.status}</span>
                      </div>
                      {(r.refund_items || []).map((ri: any) => (
                        <p key={ri.id} className="text-xs text-muted-foreground">{ri.product_name}: {ri.refund_amount?.toLocaleString()} RWF</p>
                      ))}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
          <DialogFooter><Button variant="outline" onClick={() => setDetailOrder(null)}>Close</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
