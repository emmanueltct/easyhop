import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { commissionModeLabels, getCalculationMethodLabel } from "@/hooks/useCommissionCalculator";
import { getAdjustedOrderFinancials } from "@/lib/order-financials";
import { normalizeRefundItems } from "@/lib/refund-utils";
import { formatDateTime } from "@/lib/formatters";
import { Eye, Search, ChevronLeft, ChevronRight, DollarSign } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";

const PAGE_SIZE = 10;

export default function AdminCommissionReports() {
  const [orders, setOrders] = useState<any[]>([]);
  const [markets, setMarkets] = useState<{ id: string; name: string }[]>([]);
  const [profiles, setProfiles] = useState<Record<string, any>>({});
  const [refundsByOrder, setRefundsByOrder] = useState<Record<string, any[]>>({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filterMarket, setFilterMarket] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);
  const [detailOrder, setDetailOrder] = useState<any>(null);

  useEffect(() => {
    const fetch = async () => {
      const [{ data: ordersData }, { data: mkts }, { data: profs }, { data: refunds }] = await Promise.all([
        supabase.from("orders").select("*").order("created_at", { ascending: false }),
        supabase.from("markets").select("id, name"),
        supabase.from("profiles").select("user_id, full_name, email, phone"),
        supabase.from("refunds").select("*, refund_items(*)"),
      ]);
      setOrders(ordersData || []);
      setMarkets((mkts as any[]) || []);
      const pm: Record<string, any> = {};
      (profs || []).forEach((p: any) => { pm[p.user_id] = p; });
      setProfiles(pm);

      // Group refund items by order_id
      const rMap: Record<string, any[]> = {};
      (refunds || []).forEach((r: any) => {
        if (!rMap[r.order_id]) rMap[r.order_id] = [];
        rMap[r.order_id].push(...normalizeRefundItems(r.refund_items || []));
      });
      setRefundsByOrder(rMap);
      setLoading(false);
    };
    fetch();
  }, []);

  const getFinancials = (order: any) => {
    const refundSources = refundsByOrder[order.id] || [];
    return getAdjustedOrderFinancials(order, refundSources);
  };

  const filtered = orders.filter(o => {
    const snap = o.commission_snapshot || {};
    if (snap.commission_mode === undefined && (o.platform_fee === 0 && o.agent_commission === 0)) return false;
    if (filterMarket !== "all" && o.market_id !== filterMarket) return false;
    if (filterStatus !== "all" && o.status !== filterStatus) return false;
    if (dateFrom && o.created_at < dateFrom) return false;
    if (dateTo && o.created_at > dateTo + "T23:59:59") return false;
    if (search) {
      const s = search.toLowerCase();
      const buyerName = profiles[o.user_id]?.full_name?.toLowerCase() || "";
      if (!o.id.includes(s) && !buyerName.includes(s)) return false;
    }
    return true;
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const totals = filtered.reduce((acc, o) => {
    const fin = getFinancials(o);
    acc.totalCommission += fin.totalCommission;
    acc.agentCommission += fin.agentCommission;
    acc.platformFee += fin.platformFee;
    acc.orderAmount += fin.orderAmount;
    return acc;
  }, { totalCommission: 0, agentCommission: 0, platformFee: 0, orderAmount: 0 });

  if (loading) return <div className="flex items-center justify-center py-20"><div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" /></div>;

  const getMarketName = (id: string) => markets.find(m => m.id === id)?.name || id.slice(0, 8);

  return (
    <div>
      <div className="mb-6 flex items-center gap-2">
        <DollarSign className="h-5 w-5 text-primary" />
        <h2 className="text-lg font-semibold text-foreground">Commission Reports</h2>
      </div>

      {/* Summary cards */}
      <div className="grid gap-4 sm:grid-cols-4 mb-6">
        <div className="rounded-xl border bg-card p-4">
          <p className="text-xs text-muted-foreground">Order Amount (Seller Totals)</p>
          <p className="text-xl font-bold text-foreground">{totals.orderAmount.toLocaleString()} RWF</p>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <p className="text-xs text-muted-foreground">Total Commission</p>
          <p className="text-xl font-bold text-foreground">{totals.totalCommission.toLocaleString()} RWF</p>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <p className="text-xs text-muted-foreground">Agent Commission</p>
          <p className="text-xl font-bold text-primary">{totals.agentCommission.toLocaleString()} RWF</p>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <p className="text-xs text-muted-foreground">Platform Earnings</p>
          <p className="text-xl font-bold text-foreground">{totals.platformFee.toLocaleString()} RWF</p>
        </div>
      </div>

      {/* Filters */}
      <div className="mb-4 flex flex-wrap gap-3 items-end">
        <div className="relative flex-1 min-w-[180px] max-w-xs">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} placeholder="Search..." className="pl-10" />
        </div>
        <div>
          <Label className="text-xs">Market</Label>
          <Select value={filterMarket} onValueChange={v => { setFilterMarket(v); setPage(1); }}>
            <SelectTrigger className="mt-1 w-[160px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Markets</SelectItem>
              {markets.map(m => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs">Status</Label>
          <Select value={filterStatus} onValueChange={v => { setFilterStatus(v); setPage(1); }}>
            <SelectTrigger className="mt-1 w-[140px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All</SelectItem>
              <SelectItem value="delivered">Delivered</SelectItem>
              <SelectItem value="buyer_confirmed">Confirmed</SelectItem>
              <SelectItem value="in_delivery">In Delivery</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs">From</Label>
          <Input type="date" value={dateFrom} onChange={e => { setDateFrom(e.target.value); setPage(1); }} className="mt-1 w-[140px]" />
        </div>
        <div>
          <Label className="text-xs">To</Label>
          <Input type="date" value={dateTo} onChange={e => { setDateTo(e.target.value); setPage(1); }} className="mt-1 w-[140px]" />
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/50">
              <th className="px-4 py-3 text-left font-semibold text-foreground">Order</th>
              <th className="px-4 py-3 text-left font-semibold text-foreground">Market</th>
              <th className="px-4 py-3 text-left font-semibold text-foreground">Mode</th>
              <th className="px-4 py-3 text-left font-semibold text-foreground">Order Amt</th>
              <th className="px-4 py-3 text-left font-semibold text-foreground">Commission</th>
              <th className="px-4 py-3 text-left font-semibold text-foreground">Agent</th>
              <th className="px-4 py-3 text-left font-semibold text-foreground">Platform</th>
              <th className="px-4 py-3 text-left font-semibold text-foreground">Date & Time</th>
              <th className="px-4 py-3 text-right font-semibold text-foreground">Details</th>
            </tr>
          </thead>
          <tbody>
            {paginated.map(o => {
              const fin = getFinancials(o);
              const snap = o.commission_snapshot || {};
              const mode = snap.commission_mode || "—";
              return (
                <tr key={o.id} className="border-b hover:bg-muted/30">
                  <td className="px-4 py-3 font-mono text-xs text-foreground">#{o.id.slice(0, 8)}</td>
                  <td className="px-4 py-3 text-foreground">{getMarketName(o.market_id)}</td>
                  <td className="px-4 py-3 text-xs"><span className="rounded-full bg-primary/10 px-2 py-0.5 text-primary font-medium">{commissionModeLabels[mode] || mode}</span></td>
                  <td className="px-4 py-3 text-foreground">{fin.orderAmount.toLocaleString()} RWF</td>
                  <td className="px-4 py-3 font-semibold text-foreground">{fin.totalCommission.toLocaleString()} RWF</td>
                  <td className="px-4 py-3 text-primary font-medium">{fin.agentCommission.toLocaleString()} RWF</td>
                  <td className="px-4 py-3 text-foreground">{fin.platformFee.toLocaleString()} RWF</td>
                  <td className="px-4 py-3 text-muted-foreground text-xs">{formatDateTime(o.created_at)}</td>
                  <td className="px-4 py-3 text-right">
                    <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setDetailOrder(o)}><Eye className="h-4 w-4" /></Button>
                  </td>
                </tr>
              );
            })}
            {paginated.length === 0 && (
              <tr><td colSpan={9} className="px-4 py-8 text-center text-muted-foreground">No commission data found</td></tr>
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

      {/* Detail Dialog */}
      <Dialog open={!!detailOrder} onOpenChange={() => setDetailOrder(null)}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Commission Detail — #{detailOrder?.id.slice(0, 8)}</DialogTitle><DialogDescription className="sr-only">Review the commission and payment details for this order.</DialogDescription></DialogHeader>
          {detailOrder && (() => {
            const snap = detailOrder.commission_snapshot || {};
            const fin = getFinancials(detailOrder);
            const buyer = profiles[detailOrder.user_id];
            const agent = detailOrder.assigned_agent_id ? profiles[detailOrder.assigned_agent_id] : null;

            return (
              <div className="space-y-4 text-sm">
                <div className="grid grid-cols-2 gap-3">
                  <div><span className="text-muted-foreground">Commission Mode:</span><br /><span className="font-semibold">{commissionModeLabels[snap.commission_mode] || snap.commission_mode || "—"}</span></div>
                  <div><span className="text-muted-foreground">Calculation Method:</span><br /><span className="font-semibold">{getCalculationMethodLabel(snap.calculation_method || "", snap.commission_mode)}</span></div>
                  <div><span className="text-muted-foreground">Order Amount (Seller):</span><br /><span className="font-semibold">{fin.orderAmount.toLocaleString()} RWF</span></div>
                  <div><span className="text-muted-foreground">Buyer Total (Items):</span><br /><span className="font-semibold">{fin.buyerItemsTotal.toLocaleString()} RWF</span></div>
                </div>

                <div className="rounded-lg border p-3 space-y-2">
                  <div className="flex justify-between"><span className="text-muted-foreground">Total Commission:</span><span className="font-bold text-primary">{fin.totalCommission.toLocaleString()} RWF</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Agent ({snap.agent_percentage || 0}%):</span><span className="font-semibold">{fin.agentCommission.toLocaleString()} RWF</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Platform Fee:</span><span className="font-semibold">{fin.platformFee.toLocaleString()} RWF</span></div>
                </div>

                <div className="rounded-lg border p-3 space-y-2">
                  <div className="flex justify-between"><span className="text-muted-foreground">Buyer Paid:</span><span className="font-bold">{fin.buyerPayableTotal.toLocaleString()} RWF</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Seller Receives (Net):</span><span className="font-bold">{fin.sellerNet.toLocaleString()} RWF</span></div>
                  {fin.refundTotal > 0 && <div className="flex justify-between text-destructive"><span>Refunds:</span><span className="font-bold">-{fin.refundTotal.toLocaleString()} RWF</span></div>}
                </div>

                {/* Per-item breakdown */}
                <div>
                  <h4 className="font-semibold text-foreground mb-2">Per-Item Commission Breakdown</h4>
                  <div className="overflow-x-auto rounded-lg border">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b bg-muted/50">
                          <th className="px-3 py-2 text-left text-foreground">Product</th>
                          <th className="px-3 py-2 text-right text-foreground">Qty</th>
                          <th className="px-3 py-2 text-right text-foreground">Seller Price</th>
                          <th className="px-3 py-2 text-right text-foreground">Buyer Price</th>
                          <th className="px-3 py-2 text-right text-foreground">Commission</th>
                          <th className="px-3 py-2 text-right text-foreground">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {fin.items.map((item, i) => (
                          <tr key={i} className={`border-b ${item.isRefunded ? "bg-destructive/5" : ""}`}>
                            <td className="px-3 py-2 text-foreground">{item.productName || "—"}</td>
                            <td className="px-3 py-2 text-right text-foreground">{item.quantity}</td>
                            <td className="px-3 py-2 text-right text-foreground">{item.sellerPrice.toLocaleString()}</td>
                            <td className="px-3 py-2 text-right text-foreground">{item.buyerPrice.toLocaleString()}</td>
                            <td className="px-3 py-2 text-right text-primary font-medium">{item.commissionTotal.toLocaleString()}</td>
                            <td className="px-3 py-2 text-right">
                              {item.isRefunded
                                ? <span className="text-destructive font-medium">Refunded (-{item.refundAmt.toLocaleString()})</span>
                                : <span className="text-muted-foreground">Active</span>
                              }
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <p className="text-muted-foreground font-medium mb-1">Buyer</p>
                    <p className="text-foreground">{buyer?.full_name || "—"}</p>
                    <p className="text-muted-foreground">{buyer?.phone || ""} {buyer?.email || ""}</p>
                  </div>
                  {agent && (
                    <div>
                      <p className="text-muted-foreground font-medium mb-1">Agent</p>
                      <p className="text-foreground">{agent?.full_name || "—"}</p>
                      <p className="text-muted-foreground">{agent?.phone || ""} {agent?.email || ""}</p>
                    </div>
                  )}
                </div>

                <div className="text-xs text-muted-foreground">
                  Order placed: {formatDateTime(detailOrder.created_at)}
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
