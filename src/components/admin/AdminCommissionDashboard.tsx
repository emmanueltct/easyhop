import { useState, useEffect, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";
import { formatDateTime } from "@/lib/formatters";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Calendar, TrendingUp, DollarSign, Percent, ShoppingCart, Eye, Search, ChevronLeft, ChevronRight, Phone, Mail } from "lucide-react";
import { motion } from "framer-motion";
import { resolveOrderSellers, type SellerInfo } from "@/hooks/useOrderSellerResolver";
import { getAdjustedOrderFinancials } from "@/lib/order-financials";

type DateRange = "7d" | "30d" | "90d" | "custom";
const PAGE_SIZE = 15;
const commissionStatuses = ["in_delivery", "delivered", "buyer_confirmed", "packed", "shopping"];

export default function AdminCommissionDashboard() {
  const [orders, setOrders] = useState<any[]>([]);
  const [fees, setFees] = useState<any>(null);
  const [profiles, setProfiles] = useState<Record<string, any>>({});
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
  const [detailItemStatuses, setDetailItemStatuses] = useState<any[]>([]);
  const [sellerProfiles, setSellerProfiles] = useState<Record<string, SellerInfo>>({});
  const [listingSellerMap, setListingSellerMap] = useState<Record<string, string>>({});
  const [refundsByOrder, setRefundsByOrder] = useState<Record<string, any[]>>({});

  useEffect(() => {
    const fetch = async () => {
      const [{ data: ordersData }, { data: feesData }, { data: marketsData }, { data: refundsData }] = await Promise.all([
        supabase.from("orders").select("*").order("created_at", { ascending: false }),
        supabase.from("platform_fees").select("*").limit(1).single(),
        supabase.from("markets").select("id, name"),
        supabase.from("refunds").select("*, refund_items(*)"),
      ]);
      setOrders(ordersData || []);
      setFees(feesData);
      const mMap: Record<string, string> = {};
      (marketsData || []).forEach((m: any) => { mMap[m.id] = m.name; });
      setMarkets(mMap);

      const rMap: Record<string, any[]> = {};
      (refundsData || []).forEach((r: any) => {
        if (!rMap[r.order_id]) rMap[r.order_id] = [];
        (r.refund_items || []).forEach((ri: any) => rMap[r.order_id].push(ri));
      });
      setRefundsByOrder(rMap);

      const userIds = [...new Set((ordersData || []).flatMap((o: any) => [o.user_id, o.assigned_agent_id].filter(Boolean)))];
      if (userIds.length > 0) {
        const { data: profs } = await supabase.from("profiles").select("user_id, full_name, phone, email").in("user_id", userIds);
        const pMap: Record<string, any> = {};
        (profs || []).forEach((p: any) => { pMap[p.user_id] = p; });
        setProfiles(pMap);
      }
      setLoading(false);
    };
    fetch();
  }, []);

  const { filtered, totalCommission, totalRevenue, totalAgentComm, totalPlatformComm, totalSellerAmount, chartData } = useMemo(() => {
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
      if (statusFilter !== "all" && o.status !== statusFilter) return false;
      if (statusFilter === "all" && !commissionStatuses.includes(o.status)) return false;
      if (marketFilter !== "all" && o.market_id !== marketFilter) return false;
      if (searchQ) {
        const s = searchQ.toLowerCase();
        const buyerName = profiles[o.user_id]?.full_name || "";
        if (!o.id.includes(s) && !buyerName.toLowerCase().includes(s)) return false;
      }
      return true;
    });

    const totalCommission = filtered.reduce((s, o) => {
      const snap = o.commission_snapshot;
      return s + (snap?.total_commission ?? ((o.platform_fee || 0) + (o.agent_commission || 0)));
    }, 0);
    const totalRevenue = filtered.reduce((s, o) => s + (o.total || 0), 0);
    const totalAgentComm = filtered.reduce((s, o) => {
      const snap = o.commission_snapshot;
      return s + (snap?.agent_commission ?? (o.agent_commission || 0));
    }, 0);
    const totalPlatformComm = totalCommission - totalAgentComm;

    const totalSellerAmount = filtered.reduce((s, o) => {
      const snap = o.commission_snapshot;
      if (snap && Array.isArray(snap.items)) {
        return s + snap.items.reduce((is: number, item: any) => is + ((item.seller_price || item.unit_price || 0) * (item.quantity || 1)), 0);
      }
      return s + (o.total || 0) - (o.platform_fee || 0) - (o.transport_fee || 0);
    }, 0);

    const dayMap: Record<string, { commission: number; agent: number; platform: number }> = {};
    for (const o of filtered) {
      const key = o.created_at.split("T")[0];
      const snap = o.commission_snapshot;
      const tc = snap?.total_commission ?? ((o.platform_fee || 0) + (o.agent_commission || 0));
      const ac = snap?.agent_commission ?? (o.agent_commission || 0);
      if (!dayMap[key]) dayMap[key] = { commission: 0, agent: 0, platform: 0 };
      dayMap[key].commission += tc;
      dayMap[key].agent += ac;
      dayMap[key].platform += tc - ac;
    }
    const chartData = Object.entries(dayMap).sort(([a], [b]) => a.localeCompare(b)).map(([date, v]) => ({
      date: new Date(date).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      "Total Commission": v.commission,
      "Agent Share": v.agent,
      "Platform Share": v.platform,
    }));

    return { filtered, totalCommission, totalRevenue, totalAgentComm, totalPlatformComm, totalSellerAmount, chartData };
  }, [orders, range, customFrom, customTo, searchQ, statusFilter, marketFilter, profiles]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const openDetail = async (order: any) => {
    setDetailOrder(order);
    const [{ data: refunds }, { data: itemStatuses }] = await Promise.all([
      supabase.from("refunds").select("*, refund_items(*)").eq("order_id", order.id),
      supabase.from("order_item_statuses").select("*").eq("order_id", order.id),
    ]);
    setDetailRefunds(refunds || []);
    setDetailItemStatuses(itemStatuses || []);

    // Resolve sellers via product_market_listings
    const cartItems = Array.isArray(order.cart_snapshot) ? order.cart_snapshot : [];
    const productIds = [...new Set(cartItems.map((ci: any) => ci.product_id).filter(Boolean))] as string[];
    let lsMap: Record<string, string> = {};
    if (productIds.length > 0) {
      const { data: listings } = await supabase
        .from("product_market_listings")
        .select("product_id, seller_id")
        .in("product_id", productIds)
        .eq("market_id", order.market_id);
      (listings || []).forEach((l: any) => { lsMap[l.product_id] = l.seller_id; });
    }
    setListingSellerMap(lsMap);

    const sellers = await resolveOrderSellers(order, itemStatuses || []);
    setSellerProfiles(sellers);
  };

  const ranges: { key: DateRange; label: string }[] = [
    { key: "7d", label: "7 Days" }, { key: "30d", label: "30 Days" },
    { key: "90d", label: "90 Days" }, { key: "custom", label: "Custom" },
  ];

  if (loading) return <div className="flex items-center justify-center py-20"><div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" /></div>;

  const getGroupedItems = (order: any) => {
    const snap = order.commission_snapshot;
    const cartItems = Array.isArray(order.cart_snapshot) ? order.cart_snapshot : [];
    const snapItems = snap && Array.isArray(snap.items) ? snap.items : [];
    const refundedVariations = new Set<string>();
    const refundedNames = new Set<string>();
    detailRefunds.forEach((r: any) => (r.refund_items || []).forEach((ri: any) => {
      if (ri.variation_id) refundedVariations.add(ri.variation_id);
      refundedNames.add(ri.product_name);
    }));

    const items = cartItems.map((ci: any, idx: number) => {
      const si = snapItems[idx] || {};
      const sellerPrice = si.seller_price || ci.unit_price || 0;
      const buyerPrice = si.buyer_price || ci.unit_price || 0;
      const commission = si.commission || 0;
      const sellerId = ci.seller_id || si.seller_id || listingSellerMap[ci.product_id] || detailItemStatuses.find((is: any) => is.variation_id === ci.variation_id)?.seller_id || "unknown";
      const isRefunded = (ci.variation_id && refundedVariations.has(ci.variation_id)) ||
        detailItemStatuses.some((is: any) => is.variation_id === ci.variation_id && is.status === "not_available");
      const refundAmt = isRefunded ? detailRefunds.flatMap((r: any) => r.refund_items || []).find((ri: any) => ri.variation_id === ci.variation_id || ri.product_name === ci.product_name)?.refund_amount || 0 : 0;
      return { ...ci, sellerPrice, buyerPrice, commission, sellerId, isRefunded, refundAmt };
    });

    const grouped: Record<string, { sellerName: string; sellerPhone: string; sellerEmail: string; items: any[]; sellerTotal: number; refundTotal: number }> = {};
    items.forEach((item: any) => {
      const key = item.sellerId;
      if (!grouped[key]) {
        const sp = sellerProfiles[key] || profiles[key];
        grouped[key] = { sellerName: sp?.full_name || "Unknown Seller", sellerPhone: sp?.phone || "", sellerEmail: sp?.email || "", items: [], sellerTotal: 0, refundTotal: 0 };
      }
      grouped[key].items.push(item);
      grouped[key].sellerTotal += item.sellerPrice * (item.quantity || 1);
      if (item.isRefunded) grouped[key].refundTotal += item.refundAmt;
    });
    return grouped;
  };

  return (
    <div className="space-y-6">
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
            <SelectItem value="shopping">Shopping</SelectItem>
            <SelectItem value="packed">Packed</SelectItem>
            <SelectItem value="in_delivery">In Delivery</SelectItem>
            <SelectItem value="delivered">Delivered</SelectItem>
            <SelectItem value="buyer_confirmed">Confirmed</SelectItem>
          </SelectContent>
        </Select>
        <Select value={marketFilter} onValueChange={v => { setMarketFilter(v); setPage(1); }}>
          <SelectTrigger className="w-[160px] h-9"><SelectValue placeholder="Market" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Markets</SelectItem>
            {Object.entries(markets).map(([id, name]) => <SelectItem key={id} value={id}>{name}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: "Total Orders", value: `${filtered.length}`, icon: ShoppingCart },
          { label: "Total Order Amount", value: `${totalRevenue.toLocaleString()}`, icon: DollarSign },
          { label: "Seller Amount", value: `${totalSellerAmount.toLocaleString()}`, icon: DollarSign },
          { label: "Total Fee", value: `${totalCommission.toLocaleString()}`, icon: Percent },
          { label: "Agent Fee", value: `${totalAgentComm.toLocaleString()}`, icon: DollarSign },
          { label: "Platform Fee", value: `${totalPlatformComm.toLocaleString()}`, icon: TrendingUp },
        ].map((stat, i) => (
          <motion.div key={stat.label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="rounded-xl border bg-card p-3 shadow-sm">
            <div className="mb-1 flex items-center gap-1.5 text-muted-foreground">
              <stat.icon className="h-3.5 w-3.5 text-primary" />
              <span className="text-[11px]">{stat.label}</span>
            </div>
            <p className="text-sm font-bold text-foreground">{stat.value} <span className="text-[10px] font-normal text-muted-foreground">RWF</span></p>
          </motion.div>
        ))}
      </div>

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

      <div className="rounded-xl border bg-card p-5 shadow-sm">
        <h4 className="font-medium text-foreground mb-3">Commission Per Order</h4>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/50">
                <th className="px-3 py-2 text-left font-semibold text-foreground">Order</th>
                <th className="px-3 py-2 text-left font-semibold text-foreground">Buyer</th>
                <th className="px-3 py-2 text-left font-semibold text-foreground">Market</th>
                <th className="px-3 py-2 text-left font-semibold text-foreground">Total</th>
                <th className="px-3 py-2 text-left font-semibold text-foreground">Seller Amt</th>
                <th className="px-3 py-2 text-left font-semibold text-foreground">Fee</th>
                <th className="px-3 py-2 text-left font-semibold text-foreground">Agent</th>
                <th className="px-3 py-2 text-left font-semibold text-foreground">Platform</th>
                <th className="px-3 py-2 text-left font-semibold text-foreground">Date</th>
                <th className="px-3 py-2 text-left font-semibold text-foreground">Status</th>
                <th className="px-3 py-2 text-right font-semibold text-foreground"></th>
              </tr>
            </thead>
            <tbody>
              {paginated.map(o => {
                const sellerAmt = (() => {
                  const snap = o.commission_snapshot;
                  if (snap && Array.isArray(snap.items)) return snap.items.reduce((s: number, it: any) => s + ((it.seller_price || it.unit_price || 0) * (it.quantity || 1)), 0);
                  return (o.total || 0) - (o.platform_fee || 0) - (o.transport_fee || 0);
                })();
                return (
                  <tr key={o.id} className="border-b hover:bg-muted/30">
                    <td className="px-3 py-2 font-mono text-xs">#{o.id.slice(0, 8)}</td>
                    <td className="px-3 py-2 text-foreground">{profiles[o.user_id]?.full_name || "—"}</td>
                    <td className="px-3 py-2 text-muted-foreground text-xs">{markets[o.market_id] || "—"}</td>
                    <td className="px-3 py-2 font-semibold">{(o.total || 0).toLocaleString()}</td>
                    <td className="px-3 py-2 text-muted-foreground">{sellerAmt.toLocaleString()}</td>
                    <td className="px-3 py-2 text-primary font-semibold">{(o.commission_snapshot?.total_commission ?? ((o.platform_fee || 0) + (o.agent_commission || 0))).toLocaleString()}</td>
                    <td className="px-3 py-2 text-muted-foreground">{(o.commission_snapshot?.agent_commission ?? (o.agent_commission || 0)).toLocaleString()}</td>
                    <td className="px-3 py-2 text-muted-foreground">{(o.commission_snapshot?.platform_fee ?? ((o.platform_fee || 0) - (o.agent_commission || 0))).toLocaleString()}</td>
                    <td className="px-3 py-2 text-xs text-muted-foreground">{formatDateTime(o.created_at)}</td>
                    <td className="px-3 py-2"><span className="rounded-full px-2 py-0.5 text-xs font-medium bg-primary/10 text-primary capitalize">{o.status.replace(/_/g, " ")}</span></td>
                    <td className="px-3 py-2 text-right">
                      <Button size="sm" variant="outline" className="h-7 text-xs rounded-lg" onClick={() => openDetail(o)}><Eye className="h-3 w-3 mr-1" /> Details</Button>
                    </td>
                  </tr>
                );
              })}
              {paginated.length === 0 && <tr><td colSpan={11} className="px-3 py-8 text-center text-muted-foreground">No orders in this period</td></tr>}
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

      {/* Detail Dialog — Grouped by Seller with contact */}
      <Dialog open={!!detailOrder} onOpenChange={() => setDetailOrder(null)}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Order #{detailOrder?.id.slice(0, 8)} — Commission Detail</DialogTitle></DialogHeader>
          {detailOrder && (() => {
            const grouped = getGroupedItems(detailOrder);
            const totalRefunds = detailRefunds.reduce((s, r) => s + (r.total_refund_amount || 0), 0);
            const totalBuyerPaid = detailOrder.total || 0;
            const totalFee = detailOrder.platform_fee || 0;
            const agentFee = detailOrder.agent_commission || 0;
            const platformFee = totalFee - agentFee;

            return (
              <div className="space-y-5 text-sm">
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  <div className="rounded-lg border p-2">
                    <span className="text-[10px] text-muted-foreground block">Buyer</span>
                    <span className="font-medium">{profiles[detailOrder.user_id]?.full_name || "—"}</span>
                    {profiles[detailOrder.user_id]?.phone && <span className="text-[10px] text-muted-foreground block flex items-center gap-1"><Phone className="h-2.5 w-2.5" />{profiles[detailOrder.user_id].phone}</span>}
                    {profiles[detailOrder.user_id]?.email && <span className="text-[10px] text-muted-foreground block flex items-center gap-1"><Mail className="h-2.5 w-2.5" />{profiles[detailOrder.user_id].email}</span>}
                  </div>
                  <div className="rounded-lg border p-2">
                    <span className="text-[10px] text-muted-foreground block">Agent</span>
                    <span className="font-medium">{profiles[detailOrder.assigned_agent_id]?.full_name || "—"}</span>
                    {profiles[detailOrder.assigned_agent_id]?.phone && <span className="text-[10px] text-muted-foreground block flex items-center gap-1"><Phone className="h-2.5 w-2.5" />{profiles[detailOrder.assigned_agent_id].phone}</span>}
                    {profiles[detailOrder.assigned_agent_id]?.email && <span className="text-[10px] text-muted-foreground block flex items-center gap-1"><Mail className="h-2.5 w-2.5" />{profiles[detailOrder.assigned_agent_id].email}</span>}
                  </div>
                  <div className="rounded-lg border p-2"><span className="text-[10px] text-muted-foreground block">Market</span><span className="font-medium">{markets[detailOrder.market_id] || "—"}</span></div>
                  <div className="rounded-lg border p-2"><span className="text-[10px] text-muted-foreground block">Status</span><span className="font-medium capitalize">{detailOrder.status.replace(/_/g, " ")}</span></div>
                  <div className="rounded-lg border p-2 bg-primary/5">
                    <span className="text-[10px] text-muted-foreground block">Commission Mode</span>
                    <span className="font-medium text-primary capitalize">{(detailOrder.commission_snapshot?.commission_mode || detailOrder.commission_snapshot?.mode || fees?.commission_mode || "—").replace(/_/g, " ")}</span>
                    {detailOrder.commission_snapshot?.method && <span className="text-[10px] text-muted-foreground block">{detailOrder.commission_snapshot.method}</span>}
                  </div>
                </div>

                {Object.entries(grouped).map(([sellerId, group]) => (
                  <div key={sellerId} className="rounded-xl border p-4">
                    <div className="mb-2">
                      <h4 className="font-semibold text-foreground">{group.sellerName}</h4>
                      <div className="flex flex-wrap gap-3 mt-1">
                        {group.sellerPhone && (
                          <span className="flex items-center gap-1 text-xs text-muted-foreground">
                            <Phone className="h-3 w-3" /> {group.sellerPhone}
                          </span>
                        )}
                        {group.sellerEmail && (
                          <span className="flex items-center gap-1 text-xs text-muted-foreground">
                            <Mail className="h-3 w-3" /> {group.sellerEmail}
                          </span>
                        )}
                      </div>
                    </div>
                    <table className="w-full text-xs">
                      <thead><tr className="border-b">
                        <th className="py-1 text-left">Product</th>
                        <th className="py-1 text-right">Qty</th>
                        <th className="py-1 text-right">Seller Price</th>
                        <th className="py-1 text-right">Buyer Price</th>
                        <th className="py-1 text-right">Commission</th>
                        <th className="py-1 text-right">Status</th>
                      </tr></thead>
                      <tbody>
                        {group.items.map((item: any, idx: number) => (
                          <tr key={idx} className={`border-b ${item.isRefunded ? "bg-destructive/5" : ""}`}>
                            <td className="py-1.5">{item.product_name}</td>
                            <td className="py-1.5 text-right">{item.quantity || 1}</td>
                            <td className="py-1.5 text-right">{item.sellerPrice.toLocaleString()}</td>
                            <td className="py-1.5 text-right">{item.buyerPrice.toLocaleString()}</td>
                            <td className="py-1.5 text-right text-primary">{(item.commission || 0).toLocaleString()}</td>
                            <td className="py-1.5 text-right">
                              {item.isRefunded ? (
                                <span className="text-destructive font-semibold">🔴 Refunded ({item.refundAmt.toLocaleString()})</span>
                              ) : (
                                <span className="text-primary">✅</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <div className="mt-2 flex justify-between text-xs">
                      <span className="text-muted-foreground">Seller Total: <strong className="text-foreground">{group.sellerTotal.toLocaleString()} RWF</strong></span>
                      {group.refundTotal > 0 && <span className="text-destructive">Refund: -{group.refundTotal.toLocaleString()} RWF</span>}
                      <span className="text-muted-foreground">Final: <strong className="text-foreground">{(group.sellerTotal - group.refundTotal).toLocaleString()} RWF</strong></span>
                    </div>
                  </div>
                ))}

                <div className="rounded-xl border bg-muted/30 p-4 space-y-1">
                  <h4 className="font-semibold text-foreground mb-2">Order Summary</h4>
                  <div className="flex justify-between"><span>Total Buyer Paid</span><strong>{totalBuyerPaid.toLocaleString()} RWF</strong></div>
                  <div className="flex justify-between"><span>Total Fee</span><strong className="text-primary">{totalFee.toLocaleString()} RWF</strong></div>
                  <div className="flex justify-between text-muted-foreground"><span>↳ Agent Fee</span><span>{agentFee.toLocaleString()} RWF</span></div>
                  <div className="flex justify-between text-muted-foreground"><span>↳ Platform Fee</span><span>{platformFee.toLocaleString()} RWF</span></div>
                  <div className="flex justify-between text-muted-foreground"><span>Transport</span><span>{(detailOrder.transport_fee || 0).toLocaleString()} RWF</span></div>
                  {(detailOrder.distance_cost > 0 || detailOrder.quantity_fee > 0) && (
                    <div className="flex justify-between text-muted-foreground text-xs"><span>↳ Distance: {(detailOrder.distance_cost || 0).toLocaleString()} + Qty: {(detailOrder.quantity_fee || 0).toLocaleString()}</span></div>
                  )}
                  {totalRefunds > 0 && <div className="flex justify-between text-destructive"><span>Total Refunds</span><strong>-{totalRefunds.toLocaleString()} RWF</strong></div>}
                </div>
              </div>
            );
          })()}
          <DialogFooter><Button variant="outline" onClick={() => setDetailOrder(null)}>Close</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}