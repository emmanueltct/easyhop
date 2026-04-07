import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Search, CheckCircle, XCircle, Eye, ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

const PAGE_SIZE = 10;

const statusColors: Record<string, string> = {
  pending: "bg-amber-100 text-amber-800",
  confirmed: "bg-primary/20 text-primary",
  rejected: "bg-destructive/10 text-destructive",
};

export default function AdminRefundManagement() {
  const { user } = useAuth();
  const [refunds, setRefunds] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [detailRefund, setDetailRefund] = useState<any>(null);

  const fetchRefunds = async () => {
    setLoading(true);
    const { data } = await supabase.from("refund_reports").select("*").order("created_at", { ascending: false });
    
    // Enrich with buyer/seller names
    const buyerIds = [...new Set((data || []).map((r: any) => r.buyer_id))];
    const sellerIds = [...new Set((data || []).filter((r: any) => r.seller_id).map((r: any) => r.seller_id))];
    const allIds = [...new Set([...buyerIds, ...sellerIds])];
    
    let profileMap: Record<string, any> = {};
    if (allIds.length > 0) {
      const { data: profiles } = await supabase.from("profiles").select("user_id, full_name, email, phone").in("user_id", allIds);
      (profiles || []).forEach((p: any) => { profileMap[p.user_id] = p; });
    }
    
    setRefunds((data || []).map((r: any) => ({
      ...r,
      buyer_name: profileMap[r.buyer_id]?.full_name || "Unknown",
      buyer_email: profileMap[r.buyer_id]?.email || "",
      buyer_phone: profileMap[r.buyer_id]?.phone || "",
      seller_name: r.seller_id ? (profileMap[r.seller_id]?.full_name || "Unknown") : "—",
    })));
    setLoading(false);
  };

  useEffect(() => { fetchRefunds(); }, []);

  const handleConfirm = async (refund: any) => {
    const { error } = await supabase.from("refund_reports").update({
      status: "confirmed", confirmed_by: user?.id, confirmed_at: new Date().toISOString(),
    }).eq("id", refund.id);
    if (error) { toast.error("Failed to confirm refund"); return; }
    
    await supabase.from("notifications").insert({
      user_id: refund.buyer_id, title: "Refund Confirmed",
      message: `Your refund of ${refund.refund_amount?.toLocaleString()} RWF for "${refund.product_name}" has been confirmed.`,
    });
    
    toast.success("Refund confirmed");
    fetchRefunds();
  };

  const handleReject = async (refund: any) => {
    const { error } = await supabase.from("refund_reports").update({
      status: "rejected", confirmed_by: user?.id, confirmed_at: new Date().toISOString(),
    }).eq("id", refund.id);
    if (error) { toast.error("Failed to reject refund"); return; }
    toast.success("Refund rejected");
    fetchRefunds();
  };

  const filtered = refunds.filter(r => {
    if (statusFilter !== "all" && r.status !== statusFilter) return false;
    if (!search) return true;
    const s = search.toLowerCase();
    return r.buyer_name.toLowerCase().includes(s) || r.product_name.toLowerCase().includes(s) || r.seller_name.toLowerCase().includes(s) || r.order_id?.includes(s);
  });

  const totalRefunded = filtered.reduce((sum, r) => sum + (r.refund_amount || 0), 0);
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  if (loading) return <div className="flex justify-center py-20"><div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" /></div>;

  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-3 items-center justify-between">
        <div className="flex gap-3 items-center flex-1">
          <div className="relative min-w-[200px] max-w-sm flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} placeholder="Search by buyer, product, seller..." className="pl-10" />
          </div>
          <Select value={statusFilter} onValueChange={v => { setStatusFilter(v); setPage(1); }}>
            <SelectTrigger className="w-[140px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Statuses</SelectItem>
              <SelectItem value="pending">Pending</SelectItem>
              <SelectItem value="confirmed">Confirmed</SelectItem>
              <SelectItem value="rejected">Rejected</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="rounded-xl border bg-primary/5 px-4 py-2 text-sm">
          <span className="text-muted-foreground">Total Refunded: </span>
          <span className="font-bold text-foreground">{totalRefunded.toLocaleString()} RWF</span>
          <span className="text-muted-foreground ml-2">({filtered.length} records)</span>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/50">
              <th className="px-4 py-3 text-left font-semibold text-foreground">Order</th>
              <th className="px-4 py-3 text-left font-semibold text-foreground">Buyer</th>
              <th className="px-4 py-3 text-left font-semibold text-foreground">Product</th>
              <th className="px-4 py-3 text-left font-semibold text-foreground">Amount</th>
              <th className="px-4 py-3 text-left font-semibold text-foreground">Seller</th>
              <th className="px-4 py-3 text-left font-semibold text-foreground">Status</th>
              <th className="px-4 py-3 text-left font-semibold text-foreground">Date</th>
              <th className="px-4 py-3 text-right font-semibold text-foreground">Actions</th>
            </tr>
          </thead>
          <tbody>
            <AnimatePresence>
              {paginated.map(r => (
                <motion.tr key={r.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="border-b hover:bg-muted/30 transition-colors">
                  <td className="px-4 py-3 font-mono text-xs">#{r.order_id?.slice(0, 8)}</td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-foreground">{r.buyer_name}</p>
                    <p className="text-xs text-muted-foreground">{r.buyer_email}</p>
                  </td>
                  <td className="px-4 py-3 text-foreground">{r.product_name}</td>
                  <td className="px-4 py-3 font-semibold text-foreground">{r.refund_amount?.toLocaleString()} RWF</td>
                  <td className="px-4 py-3 text-muted-foreground">{r.seller_name}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${statusColors[r.status] || "bg-muted text-muted-foreground"}`}>
                      {r.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{new Date(r.created_at).toLocaleDateString()}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setDetailRefund(r)}><Eye className="h-4 w-4" /></Button>
                      {r.status === "pending" && (
                        <>
                          <Button size="icon" variant="ghost" className="h-8 w-8 text-primary" onClick={() => handleConfirm(r)} title="Confirm"><CheckCircle className="h-4 w-4" /></Button>
                          <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive" onClick={() => handleReject(r)} title="Reject"><XCircle className="h-4 w-4" /></Button>
                        </>
                      )}
                    </div>
                  </td>
                </motion.tr>
              ))}
            </AnimatePresence>
            {paginated.length === 0 && (
              <tr><td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">
                <RotateCcw className="mx-auto h-10 w-10 opacity-20 mb-2" />
                No refund reports found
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

      <Dialog open={!!detailRefund} onOpenChange={() => setDetailRefund(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Refund Detail</DialogTitle></DialogHeader>
          {detailRefund && (
            <div className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-2">
                <div><span className="text-muted-foreground">Order:</span> <span className="font-mono ml-1">#{detailRefund.order_id?.slice(0, 8)}</span></div>
                <div><span className="text-muted-foreground">Amount:</span> <span className="font-bold ml-1">{detailRefund.refund_amount?.toLocaleString()} RWF</span></div>
                <div><span className="text-muted-foreground">Buyer:</span> <span className="ml-1">{detailRefund.buyer_name}</span></div>
                <div><span className="text-muted-foreground">Email:</span> <span className="ml-1">{detailRefund.buyer_email}</span></div>
                <div><span className="text-muted-foreground">Phone:</span> <span className="ml-1">{detailRefund.buyer_phone || "—"}</span></div>
                <div><span className="text-muted-foreground">Product:</span> <span className="ml-1">{detailRefund.product_name}</span></div>
                <div><span className="text-muted-foreground">Seller:</span> <span className="ml-1">{detailRefund.seller_name}</span></div>
                <div><span className="text-muted-foreground">Status:</span> <span className={`ml-1 rounded-full px-2 py-0.5 text-xs font-medium ${statusColors[detailRefund.status]}`}>{detailRefund.status}</span></div>
                {detailRefund.confirmed_at && <div className="col-span-2"><span className="text-muted-foreground">Processed:</span> <span className="ml-1">{new Date(detailRefund.confirmed_at).toLocaleString()}</span></div>}
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDetailRefund(null)}>Close</Button>
            {detailRefund?.status === "pending" && (
              <>
                <Button variant="outline" className="text-destructive" onClick={() => { handleReject(detailRefund); setDetailRefund(null); }}>Reject</Button>
                <Button onClick={() => { handleConfirm(detailRefund); setDetailRefund(null); }}><CheckCircle className="h-4 w-4 mr-1" /> Confirm</Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
