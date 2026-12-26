import { useState, useEffect, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { formatDateTime } from "@/lib/formatters";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Search, Eye, ChevronLeft, ChevronRight, RotateCcw, Calendar } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { normalizeRefundItems } from "@/lib/refund-utils";

const PAGE_SIZE = 10;

const statusColors: Record<string, string> = {
  pending: "bg-amber-100 text-amber-800",
  processing: "bg-blue-100 text-blue-800",
  refunded: "bg-primary/20 text-primary",
  rejected: "bg-destructive/10 text-destructive",
};

const rowBgColors: Record<string, string> = {
  pending: "bg-amber-50/60",
  processing: "bg-blue-50/60",
  refunded: "bg-emerald-50/60",
  rejected: "bg-red-50/60",
};

export default function AdminRefundManagement() {
  const { user } = useAuth();
  const [refunds, setRefunds] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);
  const [detailRefund, setDetailRefund] = useState<any>(null);
  const [detailItems, setDetailItems] = useState<any[]>([]);
  const [detailLogs, setDetailLogs] = useState<any[]>([]);

  const fetchRefunds = async () => {
    setLoading(true);
    const { data } = await supabase.from("refunds").select("*").order("created_at", { ascending: false });

    const buyerIds = [...new Set((data || []).map((r: any) => r.buyer_id))];
    let profileMap: Record<string, any> = {};
    if (buyerIds.length > 0) {
      const { data: profiles } = await supabase.from("profiles").select("user_id, full_name, email, phone").in("user_id", buyerIds);
      (profiles || []).forEach((p: any) => { profileMap[p.user_id] = p; });
    }

    // Get refund items for seller info
    const refundIds = (data || []).map((r: any) => r.id);
    let sellerMap: Record<string, Set<string>> = {};
    if (refundIds.length > 0) {
      const { data: items } = await supabase.from("refund_items").select("refund_id, seller_id, product_name").in("refund_id", refundIds);
      (items || []).forEach((i: any) => {
        if (!sellerMap[i.refund_id]) sellerMap[i.refund_id] = new Set();
        if (i.seller_id) sellerMap[i.refund_id].add(i.seller_id);
      });
    }

    // Get seller names
    const allSellerIds = [...new Set(Object.values(sellerMap).flatMap(s => [...s]))];
    let sellerNameMap: Record<string, string> = {};
    if (allSellerIds.length > 0) {
      const { data: sp } = await supabase.from("profiles").select("user_id, full_name").in("user_id", allSellerIds);
      (sp || []).forEach((p: any) => { sellerNameMap[p.user_id] = p.full_name || "Unknown"; });
    }

    setRefunds((data || []).map((r: any) => ({
      ...r,
      buyer_name: profileMap[r.buyer_id]?.full_name || "Unknown",
      buyer_email: profileMap[r.buyer_id]?.email || "",
      buyer_phone: profileMap[r.buyer_id]?.phone || "",
      seller_names: [...(sellerMap[r.id] || [])].map(sid => sellerNameMap[sid] || "Unknown").join(", ") || "—",
    })));
    setLoading(false);
  };

  useEffect(() => { fetchRefunds(); }, []);

  const handleStatusChange = async (refund: any, newStatus: string) => {
    const { error } = await supabase.from("refunds").update({
      status: newStatus, processed_by: user?.id, processed_at: new Date().toISOString(),
    }).eq("id", refund.id);
    if (error) { toast.error("Failed to update status"); return; }

    await supabase.from("refund_logs").insert({
      refund_id: refund.id, action: "status_changed", performed_by: user?.id || "",
      old_status: refund.status, new_status: newStatus, note: `Status changed to ${newStatus}`,
    });

    if (newStatus === "refunded") {
      await supabase.from("notifications").insert({
        user_id: refund.buyer_id, title: "Refund Processed",
        message: `Your refund of ${refund.total_refund_amount?.toLocaleString()} RWF has been processed.`,
      });
    }

    toast.success(`Refund status updated to ${newStatus}`);
    fetchRefunds();
  };

  const openDetail = async (refund: any) => {
    setDetailRefund(refund);
    const [{ data: items }, { data: logs }] = await Promise.all([
      supabase.from("refund_items").select("*").eq("refund_id", refund.id),
      supabase.from("refund_logs").select("*").eq("refund_id", refund.id).order("created_at", { ascending: true }),
    ]);
    // Resolve seller names for items
    const sellerIds = [...new Set((items || []).map((i: any) => i.seller_id).filter(Boolean))] as string[];
    let sellerNameMap: Record<string, string> = {};
    if (sellerIds.length > 0) {
      const { data: sp } = await supabase.from("profiles").select("user_id, full_name, phone").in("user_id", sellerIds);
      (sp || []).forEach((p: any) => { sellerNameMap[p.user_id] = p.full_name || "Unknown"; });
    }
    // Group items by seller
    const enrichedItems = normalizeRefundItems(items || []).map((item: any) => ({
      ...item,
      seller_name: item.seller_id ? sellerNameMap[item.seller_id] || "Unknown" : "Unknown",
    }));
    setDetailItems(enrichedItems);
    setDetailLogs(logs || []);
  };

  const filtered = useMemo(() => {
    return refunds.filter(r => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (dateFrom && new Date(r.created_at) < new Date(dateFrom)) return false;
      if (dateTo) { const to = new Date(dateTo); to.setHours(23,59,59); if (new Date(r.created_at) > to) return false; }
      if (!search) return true;
      const s = search.toLowerCase();
      return r.buyer_name?.toLowerCase().includes(s) || r.order_id?.includes(s) || r.seller_names?.toLowerCase().includes(s);
    });
  }, [refunds, statusFilter, dateFrom, dateTo, search]);

  const totalRefunded = filtered.reduce((sum, r) => sum + (r.total_refund_amount || 0), 0);
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  if (loading) return <div className="flex justify-center py-20"><div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" /></div>;

  return (
    <div>
      {/* Filters */}
      <div className="mb-4 flex flex-wrap gap-3 items-center justify-between">
        <div className="flex gap-2 items-center flex-wrap flex-1">
          <div className="relative min-w-[180px] max-w-sm flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} placeholder="Search order, buyer, seller..." className="pl-10" />
          </div>
          <Select value={statusFilter} onValueChange={v => { setStatusFilter(v); setPage(1); }}>
            <SelectTrigger className="w-[130px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All</SelectItem>
              <SelectItem value="pending">Pending</SelectItem>
              <SelectItem value="processing">Processing</SelectItem>
              <SelectItem value="refunded">Refunded</SelectItem>
              <SelectItem value="rejected">Rejected</SelectItem>
            </SelectContent>
          </Select>
          <div className="flex items-center gap-1">
            <Calendar className="h-4 w-4 text-muted-foreground" />
            <Input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} className="w-auto h-9 text-xs" />
            <span className="text-xs text-muted-foreground">to</span>
            <Input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} className="w-auto h-9 text-xs" />
          </div>
        </div>
        <div className="rounded-xl border bg-primary/5 px-4 py-2 text-sm">
          <span className="text-muted-foreground">Total: </span>
          <span className="font-bold text-foreground">{totalRefunded.toLocaleString()} RWF</span>
          <span className="text-muted-foreground ml-2">({filtered.length})</span>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-xl border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/50">
              <th className="px-4 py-3 text-left font-semibold text-foreground">Order</th>
              <th className="px-4 py-3 text-left font-semibold text-foreground">Buyer</th>
              <th className="px-4 py-3 text-left font-semibold text-foreground">Amount</th>
              <th className="px-4 py-3 text-left font-semibold text-foreground">Sellers</th>
              <th className="px-4 py-3 text-left font-semibold text-foreground">Status</th>
              <th className="px-4 py-3 text-left font-semibold text-foreground">Date</th>
              <th className="px-4 py-3 text-right font-semibold text-foreground">Actions</th>
            </tr>
          </thead>
          <tbody>
            <AnimatePresence>
              {paginated.map(r => (
                <motion.tr key={r.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className={`border-b transition-colors ${rowBgColors[r.status] || ""}`}>
                  <td className="px-4 py-3 font-mono text-xs">#{r.order_id?.slice(0, 8)}</td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-foreground">{r.buyer_name}</p>
                    <p className="text-xs text-muted-foreground">{r.buyer_email}</p>
                  </td>
                  <td className="px-4 py-3 font-semibold text-foreground">{r.total_refund_amount?.toLocaleString()} RWF</td>
                  <td className="px-4 py-3 text-muted-foreground text-xs">{r.seller_names}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${statusColors[r.status] || "bg-muted text-muted-foreground"}`}>
                      {r.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{formatDateTime(r.created_at)}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => openDetail(r)}><Eye className="h-4 w-4" /></Button>
                      {r.status === "pending" && (
                        <Select onValueChange={v => handleStatusChange(r, v)}>
                          <SelectTrigger className="h-8 w-[110px] text-xs"><SelectValue placeholder="Action..." /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="processing">Processing</SelectItem>
                            <SelectItem value="refunded">Refunded</SelectItem>
                            <SelectItem value="rejected">Rejected</SelectItem>
                          </SelectContent>
                        </Select>
                      )}
                      {r.status === "processing" && (
                        <Select onValueChange={v => handleStatusChange(r, v)}>
                          <SelectTrigger className="h-8 w-[110px] text-xs"><SelectValue placeholder="Action..." /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="refunded">Refunded</SelectItem>
                            <SelectItem value="rejected">Rejected</SelectItem>
                          </SelectContent>
                        </Select>
                      )}
                    </div>
                  </td>
                </motion.tr>
              ))}
            </AnimatePresence>
            {paginated.length === 0 && (
              <tr><td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                <RotateCcw className="mx-auto h-10 w-10 opacity-20 mb-2" />
                No refunds found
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

      {/* Detail Dialog */}
      <Dialog open={!!detailRefund} onOpenChange={() => setDetailRefund(null)}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Refund Detail — Order #{detailRefund?.order_id?.slice(0, 8)}</DialogTitle><DialogDescription className="sr-only">Review the refund request and its order details.</DialogDescription></DialogHeader>
          {detailRefund && (
            <div className="space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-2">
                <div><span className="text-muted-foreground">Buyer:</span> <span className="ml-1 font-medium">{detailRefund.buyer_name}</span></div>
                <div><span className="text-muted-foreground">Total:</span> <span className="ml-1 font-bold">{detailRefund.total_refund_amount?.toLocaleString()} RWF</span></div>
                <div><span className="text-muted-foreground">Status:</span> <span className={`ml-1 rounded-full px-2 py-0.5 text-xs font-medium ${statusColors[detailRefund.status]}`}>{detailRefund.status}</span></div>
                <div><span className="text-muted-foreground">Date:</span> <span className="ml-1">{formatDateTime(detailRefund.created_at)}</span></div>
              </div>

              {/* Items */}
              <div>
                <h4 className="font-semibold text-foreground mb-2">Refund Items</h4>
                {detailItems.length === 0 ? (
                  <p className="text-muted-foreground text-xs">No items</p>
                ) : (
                  <div className="space-y-2">
                    {(() => {
                      // Group items by seller
                      const grouped: Record<string, any[]> = {};
                      detailItems.forEach(item => {
                        const key = item.seller_name || "Unknown Seller";
                        if (!grouped[key]) grouped[key] = [];
                        grouped[key].push(item);
                      });
                      return Object.entries(grouped).map(([sellerName, items]) => (
                        <div key={sellerName} className="space-y-1">
                          <p className="text-xs font-semibold text-foreground border-b pb-1">🏪 {sellerName}</p>
                          {items.map((item: any) => (
                            <div key={item.id} className="rounded-lg border border-destructive/30 bg-destructive/5 p-3">
                              <div className="flex justify-between">
                                <span className="font-medium text-foreground">{item.product_name}</span>
                                <span className="font-bold text-destructive">{item.refund_amount?.toLocaleString()} RWF</span>
                              </div>
                              <p className="text-xs text-muted-foreground">{item.quantity} × {item.unit_price?.toLocaleString()} RWF</p>
                              {item.reason && <p className="text-xs text-muted-foreground mt-1">Reason: {item.reason}</p>}
                            </div>
                          ))}
                        </div>
                      ));
                    })()}
                  </div>
                )}
              </div>

              {/* Audit Log */}
              <div>
                <h4 className="font-semibold text-foreground mb-2">Audit Log</h4>
                {detailLogs.length === 0 ? (
                  <p className="text-muted-foreground text-xs">No log entries</p>
                ) : (
                  <div className="space-y-1">
                    {detailLogs.map(log => (
                      <div key={log.id} className="flex items-start gap-2 text-xs">
                        <span className="text-muted-foreground whitespace-nowrap">{formatDateTime(log.created_at)}</span>
                        <span className="font-medium capitalize">{log.action.replace(/_/g, " ")}</span>
                        {log.old_status && <span className="text-muted-foreground">{log.old_status} → {log.new_status}</span>}
                        {log.note && <span className="text-muted-foreground">— {log.note}</span>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDetailRefund(null)}>Close</Button>
            {detailRefund?.status === "pending" && (
              <>
                <Button variant="outline" className="text-destructive" onClick={() => { handleStatusChange(detailRefund, "rejected"); setDetailRefund(null); }}>Reject</Button>
                <Button onClick={() => { handleStatusChange(detailRefund, "processing"); setDetailRefund(null); }}>Process</Button>
              </>
            )}
            {detailRefund?.status === "processing" && (
              <Button onClick={() => { handleStatusChange(detailRefund, "refunded"); setDetailRefund(null); }}>Mark Refunded</Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
