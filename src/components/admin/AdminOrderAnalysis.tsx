import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Search, ChevronLeft, ChevronRight, PieChart, Eye, Phone, Mail } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { motion, AnimatePresence } from "framer-motion";
import { resolveOrderSellers, type SellerInfo } from "@/hooks/useOrderSellerResolver";
import { getAdjustedOrderFinancials } from "@/lib/order-financials";

const PAGE_SIZE = 10;

export default function AdminOrderAnalysis() {
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [detailOrder, setDetailOrder] = useState<any>(null);
  const [detailItemStatuses, setDetailItemStatuses] = useState<any[]>([]);
  const [detailRefunds, setDetailRefunds] = useState<any[]>([]);
  const [sellerProfiles, setSellerProfiles] = useState<Record<string, SellerInfo>>({});
  const [listingSellerMap, setListingSellerMap] = useState<Record<string, string>>({});

  useEffect(() => {
    const fetch = async () => {
      setLoading(true);
      const [{ data: ordersData }, { data: profiles }, { data: drivers }, { data: allRefunds }, { data: allItemStatuses }] = await Promise.all([
        supabase.from("orders").select("*").in("status", ["in_delivery", "delivered", "buyer_confirmed", "packed", "shopping"]).order("created_at", { ascending: false }),
        supabase.from("profiles").select("user_id, full_name, phone, email"),
        supabase.from("drivers").select("id, name, phone, email"),
        supabase.from("refunds").select("*, refund_items(*)"),
        supabase.from("order_item_statuses").select("*"),
      ]);

      const profileMap: Record<string, any> = {};
      (profiles || []).forEach((p: any) => { profileMap[p.user_id] = p; });
      const driverMap: Record<string, any> = {};
      (drivers || []).forEach((d: any) => { driverMap[d.id] = d; });

      // Group refunds and item statuses by order_id for fast lookup
      const refundsByOrder: Record<string, any[]> = {};
      (allRefunds || []).forEach((r: any) => {
        if (!refundsByOrder[r.order_id]) refundsByOrder[r.order_id] = [];
        refundsByOrder[r.order_id].push(r);
      });
      const statusesByOrder: Record<string, any[]> = {};
      (allItemStatuses || []).forEach((s: any) => {
        if (!statusesByOrder[s.order_id]) statusesByOrder[s.order_id] = [];
        statusesByOrder[s.order_id].push(s);
      });

      setOrders((ordersData || []).map((o: any) => {
        const buyer = profileMap[o.user_id];
        const agent = o.assigned_agent_id ? profileMap[o.assigned_agent_id] : null;
        const driver = o.driver_id ? driverMap[o.driver_id] : null;
        const refundSources = [
          ...(refundsByOrder[o.id] || []).flatMap((r: any) => r.refund_items || []),
          ...((statusesByOrder[o.id] || []).filter((s: any) => s.status === "not_available")),
        ];
        const adjusted = getAdjustedOrderFinancials(o, refundSources);
        return {
          ...o,
          buyer_name: buyer?.full_name || "Unknown",
          buyer_phone: buyer?.phone || "",
          buyer_email: buyer?.email || "",
          agent_name: agent?.full_name || "—",
          agent_phone: agent?.phone || "",
          agent_email: agent?.email || "",
          driver_name: driver?.name || "—",
          driver_phone: driver?.phone || "",
          driver_email: driver?.email || "",
          items_total: adjusted.buyerItemsTotal,
          seller_revenue: adjusted.sellerGross,
          system_commission: adjusted.platformFee,
          adjusted_agent_commission: adjusted.agentCommission,
          adjusted_total_commission: adjusted.totalCommission,
          refund_total: adjusted.refundTotal,
          _profileMap: profileMap,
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

  const totals = filtered.reduce((acc, o) => ({
    revenue: acc.revenue + o.total,
    seller: acc.seller + o.seller_revenue,
    agent: acc.agent + (o.agent_commission || 0),
    transport: acc.transport + (o.transport_fee || 0),
    system: acc.system + o.system_commission,
    platform: acc.platform + (o.platform_fee || 0),
  }), { revenue: 0, seller: 0, agent: 0, transport: 0, system: 0, platform: 0 });

  const openDetail = async (order: any) => {
    setDetailOrder(order);
    const [{ data: itemStatuses }, { data: refunds }] = await Promise.all([
      supabase.from("order_item_statuses").select("*").eq("order_id", order.id),
      supabase.from("refunds").select("*, refund_items(*)").eq("order_id", order.id),
    ]);
    setDetailItemStatuses(itemStatuses || []);
    setDetailRefunds(refunds || []);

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

  const getGroupedItems = (order: any) => {
    const cartItems = Array.isArray(order.cart_snapshot) ? order.cart_snapshot : [];
    const snap = order.commission_snapshot;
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
      const sellerId = ci.seller_id || si.seller_id || listingSellerMap[ci.product_id] || detailItemStatuses.find((is: any) => is.variation_id === ci.variation_id)?.seller_id || "unknown";
      const isRefunded = (ci.variation_id && refundedVariations.has(ci.variation_id)) ||
        detailItemStatuses.some((is: any) => is.variation_id === ci.variation_id && is.status === "not_available");
      const refundAmt = isRefunded ? detailRefunds.flatMap((r: any) => r.refund_items || []).find((ri: any) => ri.variation_id === ci.variation_id || ri.product_name === ci.product_name)?.refund_amount || 0 : 0;
      return { ...ci, sellerPrice, buyerPrice, sellerId, isRefunded, refundAmt };
    });

    const grouped: Record<string, { sellerName: string; sellerPhone: string; sellerEmail: string; items: any[]; sellerTotal: number; refundTotal: number }> = {};
    items.forEach((item: any) => {
      const key = item.sellerId;
      if (!grouped[key]) {
        const sp = sellerProfiles[key];
        grouped[key] = { sellerName: sp?.full_name || "Unknown Seller", sellerPhone: sp?.phone || "", sellerEmail: sp?.email || "", items: [], sellerTotal: 0, refundTotal: 0 };
      }
      grouped[key].items.push(item);
      grouped[key].sellerTotal += item.sellerPrice * (item.quantity || 1);
      if (item.isRefunded) grouped[key].refundTotal += item.refundAmt;
    });
    return grouped;
  };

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
              <th className="px-3 py-3 text-right font-semibold text-foreground"></th>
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
                  <td className="px-3 py-3 text-right">
                    <Button size="sm" variant="outline" className="h-7 text-xs rounded-lg" onClick={() => openDetail(o)}>
                      <Eye className="h-3 w-3 mr-1" /> Details
                    </Button>
                  </td>
                </motion.tr>
              ))}
            </AnimatePresence>
            {paginated.length === 0 && (
              <tr><td colSpan={9} className="px-4 py-8 text-center text-muted-foreground">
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

      {/* Detail Dialog — Grouped by Seller with contact info */}
      <Dialog open={!!detailOrder} onOpenChange={() => setDetailOrder(null)}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Order #{detailOrder?.id.slice(0, 8)} — Financial Detail</DialogTitle></DialogHeader>
          {detailOrder && (() => {
            const grouped = getGroupedItems(detailOrder);
            const totalRefunds = detailRefunds.reduce((s, r) => s + (r.total_refund_amount || 0), 0);

            return (
              <div className="space-y-5 text-sm">
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  <div className="rounded-lg border p-2">
                    <span className="text-[10px] text-muted-foreground block">Buyer</span>
                    <span className="font-medium">{detailOrder.buyer_name}</span>
                    {detailOrder.buyer_phone && <span className="text-[10px] text-muted-foreground block flex items-center gap-1"><Phone className="h-2.5 w-2.5" />{detailOrder.buyer_phone}</span>}
                    {detailOrder.buyer_email && <span className="text-[10px] text-muted-foreground block flex items-center gap-1"><Mail className="h-2.5 w-2.5" />{detailOrder.buyer_email}</span>}
                  </div>
                  <div className="rounded-lg border p-2">
                    <span className="text-[10px] text-muted-foreground block">Agent</span>
                    <span className="font-medium">{detailOrder.agent_name}</span>
                    {detailOrder.agent_phone && <span className="text-[10px] text-muted-foreground block flex items-center gap-1"><Phone className="h-2.5 w-2.5" />{detailOrder.agent_phone}</span>}
                    {detailOrder.agent_email && <span className="text-[10px] text-muted-foreground block flex items-center gap-1"><Mail className="h-2.5 w-2.5" />{detailOrder.agent_email}</span>}
                  </div>
                  <div className="rounded-lg border p-2">
                    <span className="text-[10px] text-muted-foreground block">Driver</span>
                    <span className="font-medium">{detailOrder.driver_name}</span>
                    {detailOrder.driver_phone && <span className="text-[10px] text-muted-foreground block flex items-center gap-1"><Phone className="h-2.5 w-2.5" />{detailOrder.driver_phone}</span>}
                    {detailOrder.driver_email && <span className="text-[10px] text-muted-foreground block flex items-center gap-1"><Mail className="h-2.5 w-2.5" />{detailOrder.driver_email}</span>}
                  </div>
                  <div className="rounded-lg border p-2"><span className="text-[10px] text-muted-foreground block">Status</span><span className="font-medium capitalize">{detailOrder.status.replace(/_/g, " ")}</span></div>
                  <div className="rounded-lg border p-2 bg-primary/5">
                    <span className="text-[10px] text-muted-foreground block">Commission Mode</span>
                    <span className="font-medium text-primary capitalize">{(detailOrder.commission_snapshot?.commission_mode || detailOrder.commission_snapshot?.mode || "—").replace(/_/g, " ")}</span>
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
                        <th className="py-1 text-right">Status</th>
                      </tr></thead>
                      <tbody>
                        {group.items.map((item: any, idx: number) => (
                          <tr key={idx} className={`border-b ${item.isRefunded ? "bg-destructive/5" : ""}`}>
                            <td className="py-1.5">{item.product_name}</td>
                            <td className="py-1.5 text-right">{item.quantity || 1}</td>
                            <td className="py-1.5 text-right">{item.sellerPrice.toLocaleString()}</td>
                            <td className="py-1.5 text-right">{item.buyerPrice.toLocaleString()}</td>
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
                  <div className="flex justify-between"><span>Total Buyer Paid</span><strong>{(detailOrder.total || 0).toLocaleString()} RWF</strong></div>
                  <div className="flex justify-between"><span>Total Fee</span><strong className="text-primary">{(detailOrder.platform_fee || 0).toLocaleString()} RWF</strong></div>
                  <div className="flex justify-between text-muted-foreground"><span>↳ Agent Fee</span><span>{(detailOrder.agent_commission || 0).toLocaleString()} RWF</span></div>
                  <div className="flex justify-between text-muted-foreground"><span>↳ Platform Fee</span><span>{((detailOrder.platform_fee || 0) - (detailOrder.agent_commission || 0)).toLocaleString()} RWF</span></div>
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