import { useState, useEffect, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, PieChart, Pie, Cell } from "recharts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Calendar, TrendingUp, DollarSign, Percent, ShoppingCart, Package } from "lucide-react";
import { motion } from "framer-motion";

type DateRange = "7d" | "30d" | "90d" | "custom";

const COLORS = [
  "hsl(var(--primary))",
  "hsl(var(--accent))",
  "hsl(142, 76%, 36%)",
  "hsl(38, 92%, 50%)",
  "hsl(280, 65%, 60%)",
];

export default function AdminCommissionDashboard() {
  const [orders, setOrders] = useState<any[]>([]);
  const [fees, setFees] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState<DateRange>("30d");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");

  useEffect(() => {
    const fetch = async () => {
      const [{ data: ordersData }, { data: feesData }] = await Promise.all([
        supabase.from("orders").select("*").order("created_at", { ascending: false }),
        supabase.from("platform_fees").select("*").limit(1).single(),
      ]);
      setOrders(ordersData || []);
      setFees(feesData);
      setLoading(false);
    };
    fetch();
  }, []);

  const commissionStatuses = ["in_delivery", "delivered", "buyer_confirmed"];

  const { filtered, totalCommission, totalRevenue, totalOrders, avgCommission, chartData, productSales } = useMemo(() => {
    const now = new Date();
    let from: Date;
    let to = new Date(now);

    if (range === "custom" && customFrom && customTo) {
      from = new Date(customFrom);
      to = new Date(customTo);
      to.setHours(23, 59, 59, 999);
    } else {
      const days = range === "7d" ? 7 : range === "90d" ? 90 : 30;
      from = new Date(now);
      from.setDate(from.getDate() - days);
    }

    const filtered = orders.filter(o => {
      const d = new Date(o.created_at);
      return d >= from && d <= to && commissionStatuses.includes(o.status);
    });

    const totalCommission = filtered.reduce((s, o) => s + (o.platform_fee || 0), 0);
    const totalRevenue = filtered.reduce((s, o) => s + (o.total || 0), 0);
    const avgCommission = filtered.length > 0 ? Math.round(totalCommission / filtered.length) : 0;

    // Chart data by day
    const dayMap: Record<string, { commission: number; revenue: number; orders: number }> = {};
    const cursor = new Date(from);
    while (cursor <= to) {
      const key = cursor.toISOString().split("T")[0];
      dayMap[key] = { commission: 0, revenue: 0, orders: 0 };
      cursor.setDate(cursor.getDate() + 1);
    }
    for (const o of filtered) {
      const key = o.created_at.split("T")[0];
      if (!dayMap[key]) dayMap[key] = { commission: 0, revenue: 0, orders: 0 };
      dayMap[key].commission += o.platform_fee || 0;
      dayMap[key].revenue += o.total || 0;
      dayMap[key].orders += 1;
    }
    const chartData = Object.entries(dayMap).sort(([a], [b]) => a.localeCompare(b)).map(([date, v]) => ({
      date: new Date(date).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      Commission: v.commission,
      Revenue: v.revenue,
      Orders: v.orders,
    }));

    // Product sales from cart_snapshot
    const productMap: Record<string, { name: string; qty: number; revenue: number; commission: number }> = {};
    for (const o of filtered) {
      const items = Array.isArray(o.cart_snapshot) ? o.cart_snapshot : [];
      const commissionRate = o.total > 0 ? (o.platform_fee || 0) / o.total : 0;
      for (const item of items) {
        const key = item.product_name || "Unknown";
        if (!productMap[key]) productMap[key] = { name: key, qty: 0, revenue: 0, commission: 0 };
        const itemTotal = (item.quantity || 1) * (item.unit_price || 0);
        productMap[key].qty += item.quantity || 1;
        productMap[key].revenue += itemTotal;
        productMap[key].commission += Math.round(itemTotal * commissionRate);
      }
    }
    const productSales = Object.values(productMap).sort((a, b) => b.revenue - a.revenue).slice(0, 10);

    return { filtered, totalCommission, totalRevenue, totalOrders: filtered.length, avgCommission, chartData, productSales };
  }, [orders, range, customFrom, customTo]);

  const commissionPercent = fees ? Number(fees.client_fee_percent || 0) + Number(fees.seller_fee_percent || 0) : 0;
  const commissionMode = fees?.commission_mode || "buyer";

  const ranges: { key: DateRange; label: string }[] = [
    { key: "7d", label: "7 Days" },
    { key: "30d", label: "30 Days" },
    { key: "90d", label: "90 Days" },
    { key: "custom", label: "Custom" },
  ];

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Date range selector */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <TrendingUp className="h-5 w-5 text-primary" />
          <h3 className="font-semibold text-foreground">Commission Analytics</h3>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {ranges.map(r => (
            <Button key={r.key} size="sm" variant={range === r.key ? "default" : "outline"} onClick={() => setRange(r.key)} className="text-xs h-8 rounded-lg">
              {r.label}
            </Button>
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

      {/* Stat cards */}
      <div className="grid gap-4 grid-cols-2 sm:grid-cols-4">
        {[
          { label: "Commission Rate", value: `${commissionPercent}%`, sub: `Mode: ${commissionMode}`, icon: Percent, color: "text-primary" },
          { label: "Total Commission", value: `${totalCommission.toLocaleString()} RWF`, sub: `${totalOrders} orders`, icon: DollarSign, color: "text-primary" },
          { label: "Avg Commission/Order", value: `${avgCommission.toLocaleString()} RWF`, sub: "per qualifying order", icon: ShoppingCart, color: "text-accent-foreground" },
          { label: "Total Revenue", value: `${totalRevenue.toLocaleString()} RWF`, sub: `${commissionStatuses.join(", ")}`, icon: TrendingUp, color: "text-primary" },
        ].map((stat, i) => (
          <motion.div key={stat.label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="rounded-xl border bg-card p-4 shadow-sm">
            <div className="mb-1 flex items-center gap-2 text-muted-foreground">
              <stat.icon className={`h-4 w-4 ${stat.color}`} />
              <span className="text-xs">{stat.label}</span>
            </div>
            <p className="text-xl font-bold text-foreground">{stat.value}</p>
            <p className="text-[10px] text-muted-foreground">{stat.sub}</p>
          </motion.div>
        ))}
      </div>

      {/* Commission chart */}
      <div className="rounded-xl border bg-card p-5 shadow-sm">
        <h4 className="font-medium text-foreground mb-3">Commission vs Revenue Over Time</h4>
        <div className="h-[280px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="date" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} />
              <YAxis tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "hsl(var(--card))",
                  border: "1px solid hsl(var(--border))",
                  borderRadius: "8px",
                  fontSize: "12px",
                  color: "hsl(var(--foreground))",
                }}
                formatter={(value: number) => [`${value.toLocaleString()} RWF`, undefined]}
              />
              <Legend wrapperStyle={{ fontSize: "11px" }} />
              <Bar dataKey="Commission" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Revenue" fill="hsl(var(--accent))" radius={[4, 4, 0, 0]} opacity={0.5} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Per-order commission table */}
      <div className="rounded-xl border bg-card p-5 shadow-sm">
        <h4 className="font-medium text-foreground mb-3">Commission Per Order</h4>
        <div className="overflow-x-auto max-h-[400px]">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/50">
                <th className="px-3 py-2 text-left font-semibold text-foreground">Order</th>
                <th className="px-3 py-2 text-left font-semibold text-foreground">Date</th>
                <th className="px-3 py-2 text-left font-semibold text-foreground">Order Total</th>
                <th className="px-3 py-2 text-left font-semibold text-foreground">Commission</th>
                <th className="px-3 py-2 text-left font-semibold text-foreground">Agent Share</th>
                <th className="px-3 py-2 text-left font-semibold text-foreground">Status</th>
              </tr>
            </thead>
            <tbody>
              {filtered.slice(0, 50).map(o => (
                <tr key={o.id} className="border-b hover:bg-muted/30">
                  <td className="px-3 py-2 font-mono text-xs">#{o.id.slice(0, 8)}</td>
                  <td className="px-3 py-2 text-muted-foreground">{new Date(o.created_at).toLocaleDateString()}</td>
                  <td className="px-3 py-2 font-semibold">{(o.total || 0).toLocaleString()} RWF</td>
                  <td className="px-3 py-2 text-primary font-semibold">{(o.platform_fee || 0).toLocaleString()} RWF</td>
                  <td className="px-3 py-2 text-muted-foreground">{(o.agent_commission || 0).toLocaleString()} RWF</td>
                  <td className="px-3 py-2">
                    <span className="rounded-full px-2 py-0.5 text-xs font-medium bg-primary/10 text-primary capitalize">{o.status.replace(/_/g, " ")}</span>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr><td colSpan={6} className="px-3 py-8 text-center text-muted-foreground">No qualifying orders in this period</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Product Sales Summary */}
      <div className="rounded-xl border bg-card p-5 shadow-sm">
        <div className="flex items-center gap-2 mb-3">
          <Package className="h-4 w-4 text-primary" />
          <h4 className="font-medium text-foreground">Product Sales Summary</h4>
        </div>
        {productSales.length > 0 ? (
          <div className="grid gap-4 md:grid-cols-2">
            <div className="h-[250px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={productSales} dataKey="revenue" nameKey="name" cx="50%" cy="50%" outerRadius={90} label={({ name, percent }) => `${name.slice(0, 12)} ${(percent * 100).toFixed(0)}%`} labelLine={false}>
                    {productSales.map((_, i) => (
                      <Cell key={i} fill={COLORS[i % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value: number) => [`${value.toLocaleString()} RWF`, undefined]} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b">
                    <th className="px-2 py-2 text-left font-semibold text-foreground">Product</th>
                    <th className="px-2 py-2 text-right font-semibold text-foreground">Qty</th>
                    <th className="px-2 py-2 text-right font-semibold text-foreground">Revenue</th>
                    <th className="px-2 py-2 text-right font-semibold text-foreground">Commission</th>
                  </tr>
                </thead>
                <tbody>
                  {productSales.map(p => (
                    <tr key={p.name} className="border-b hover:bg-muted/30">
                      <td className="px-2 py-2 text-foreground">{p.name}</td>
                      <td className="px-2 py-2 text-right text-muted-foreground">{p.qty}</td>
                      <td className="px-2 py-2 text-right font-semibold">{p.revenue.toLocaleString()}</td>
                      <td className="px-2 py-2 text-right text-primary font-semibold">{p.commission.toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <p className="text-muted-foreground text-center py-8">No product sales data for this period</p>
        )}
      </div>
    </div>
  );
}
