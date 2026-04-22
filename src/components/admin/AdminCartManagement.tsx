import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { formatDateTime } from "@/lib/formatters";
import { ShoppingCart, Trash2, Eye, X, ChevronLeft, ChevronRight, Search, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import { motion, AnimatePresence } from "framer-motion";

interface CartItem {
  id: string;
  product_name: string;
  quantity: number;
  unit_price: number;
  unit: string;
  unit_quantity: number;
}

interface CartRow {
  id: string;
  user_id: string;
  market_id: string;
  status: string;
  created_at: string;
  updated_at: string;
  user_name: string;
  user_email: string;
  user_phone: string;
  items: CartItem[];
  total: number;
}

const PAGE_SIZE = 10;

export default function AdminCartManagement() {
  const { user } = useAuth();
  const [carts, setCarts] = useState<CartRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [detailCart, setDetailCart] = useState<CartRow | null>(null);
  const [clearDialog, setClearDialog] = useState<CartRow | null>(null);
  const [clearReason, setClearReason] = useState("");
  const [removeItemDialog, setRemoveItemDialog] = useState<{ cart: CartRow; item: CartItem } | null>(null);

  const fetchCarts = async () => {
    setLoading(true);
    const { data: cartsData } = await supabase.from("carts").select("*");
    const { data: profiles } = await supabase.from("profiles").select("user_id, full_name, email, phone");
    if (!cartsData) { setLoading(false); return; }

    const cartsList: CartRow[] = [];
    for (const c of cartsData) {
      const { data: items } = await supabase.from("cart_items").select("*").eq("cart_id", c.id);
      const profile = profiles?.find((p: any) => p.user_id === c.user_id);
      cartsList.push({
        id: c.id,
        user_id: c.user_id,
        market_id: c.market_id,
        status: c.status,
        created_at: c.created_at,
        updated_at: c.updated_at,
        user_name: profile?.full_name || "Unknown",
        user_email: profile?.email || "—",
        user_phone: profile?.phone || "—",
        items: (items || []) as CartItem[],
        total: items?.reduce((s: number, i: any) => s + i.unit_price * i.quantity, 0) || 0,
      });
    }
    setCarts(cartsList);
    setLoading(false);
  };

  useEffect(() => { fetchCarts(); }, []);

  const logAction = async (action: string, affectedUserId: string, reason?: string, details?: any) => {
    await supabase.from("admin_activity_logs").insert({
      admin_id: user!.id,
      action,
      affected_user_id: affectedUserId,
      reason: reason || null,
      details: details || null,
    });
  };

  const sendNotification = async (userId: string, title: string, message: string, url: string = "/") => {
    await supabase.functions.invoke("notify-event", {
      body: {
        event_key: "admin.alert",
        user_ids: [userId],
        variables: { title, body: message },
        title_override: title,
        body_override: message,
        url_override: url,
      },
    });
  };

  const handleClearCart = async () => {
    if (!clearDialog || !clearReason.trim()) { toast.error("Please provide a reason"); return; }
    await supabase.from("cart_items").delete().eq("cart_id", clearDialog.id);
    await supabase.from("carts").delete().eq("id", clearDialog.id);
    await logAction("cart_cleared", clearDialog.user_id, clearReason, { cart_id: clearDialog.id, market_id: clearDialog.market_id });
    await sendNotification(clearDialog.user_id, "Cart Cleared", `Your cart has been cleared by an administrator. Reason: ${clearReason}`);
    toast.success("Cart cleared");
    setClearDialog(null);
    setClearReason("");
    setDetailCart(null);
    fetchCarts();
  };

  const handleRemoveItem = async () => {
    if (!removeItemDialog) return;
    const { cart, item } = removeItemDialog;
    await supabase.from("cart_items").delete().eq("id", item.id);
    await logAction("cart_item_removed", cart.user_id, undefined, { cart_id: cart.id, product: item.product_name });
    toast.success("Item removed");
    setRemoveItemDialog(null);
    fetchCarts();
    if (detailCart?.id === cart.id) {
      setDetailCart(prev => prev ? { ...prev, items: prev.items.filter(i => i.id !== item.id), total: prev.total - item.unit_price * item.quantity } : null);
    }
  };

  const filtered = carts.filter(c => {
    if (!search) return true;
    const s = search.toLowerCase();
    return c.user_name.toLowerCase().includes(s) || c.user_email.toLowerCase().includes(s) || c.market_id.toLowerCase().includes(s);
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} placeholder="Search by user, email, market..." className="pl-10" />
        </div>
        <span className="text-sm text-muted-foreground">{filtered.length} cart{filtered.length !== 1 ? "s" : ""}</span>
      </div>

      <div className="overflow-x-auto rounded-xl border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/50">
              <th className="px-4 py-3 text-left font-semibold text-foreground">User</th>
              <th className="px-4 py-3 text-left font-semibold text-foreground">Email</th>
              <th className="px-4 py-3 text-left font-semibold text-foreground">Phone</th>
              <th className="px-4 py-3 text-left font-semibold text-foreground">Market</th>
              <th className="px-4 py-3 text-left font-semibold text-foreground">Items</th>
              <th className="px-4 py-3 text-left font-semibold text-foreground">Total</th>
              <th className="px-4 py-3 text-left font-semibold text-foreground">Updated</th>
              <th className="px-4 py-3 text-right font-semibold text-foreground">Actions</th>
            </tr>
          </thead>
          <tbody>
            <AnimatePresence>
              {paginated.map(c => (
                <motion.tr key={c.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="border-b hover:bg-muted/30 transition-colors">
                  <td className="px-4 py-3 font-medium text-foreground">{c.user_name}</td>
                  <td className="px-4 py-3 text-muted-foreground">{c.user_email}</td>
                  <td className="px-4 py-3 text-muted-foreground">{c.user_phone}</td>
                  <td className="px-4 py-3 text-muted-foreground">{c.market_id}</td>
                  <td className="px-4 py-3 text-foreground">{c.items.length}</td>
                  <td className="px-4 py-3 font-semibold text-foreground">{c.total.toLocaleString()} RWF</td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{formatDateTime(c.updated_at)}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setDetailCart(c)} title="View Details">
                        <Eye className="h-4 w-4" />
                      </Button>
                      <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive hover:text-destructive" onClick={() => { setClearDialog(c); setClearReason(""); }} title="Clear Cart">
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </td>
                </motion.tr>
              ))}
            </AnimatePresence>
            {paginated.length === 0 && (
              <tr><td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">No carts found</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="mt-4 flex items-center justify-between">
          <span className="text-sm text-muted-foreground">Page {page} of {totalPages}</span>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>
              <ChevronLeft className="h-4 w-4 mr-1" /> Previous
            </Button>
            <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>
              Next <ChevronRight className="h-4 w-4 ml-1" />
            </Button>
          </div>
        </div>
      )}

      {/* Cart Detail Dialog */}
      <Dialog open={!!detailCart} onOpenChange={() => setDetailCart(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Cart Details</DialogTitle>
            <DialogDescription>{detailCart?.user_name} — {detailCart?.user_email} — {detailCart?.market_id}</DialogDescription>
          </DialogHeader>
          {detailCart && (
            <div className="space-y-3 max-h-[400px] overflow-y-auto">
              {detailCart.items.length === 0 ? (
                <p className="text-center text-muted-foreground py-4">Cart is empty</p>
              ) : (
                detailCart.items.map(item => (
                  <div key={item.id} className="flex items-center justify-between rounded-lg border p-3">
                    <div>
                      <p className="font-medium text-foreground">{item.product_name}</p>
                      <p className="text-sm text-muted-foreground">{item.quantity} × {item.unit_price.toLocaleString()} RWF ({item.unit_quantity} {item.unit})</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-foreground">{(item.quantity * item.unit_price).toLocaleString()} RWF</span>
                      <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" onClick={() => setRemoveItemDialog({ cart: detailCart, item })}>
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ))
              )}
              <div className="flex justify-between border-t pt-3">
                <span className="font-semibold text-foreground">Total</span>
                <span className="font-bold text-foreground">{detailCart.total.toLocaleString()} RWF</span>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDetailCart(null)}>Close</Button>
            <Button variant="destructive" onClick={() => { setClearDialog(detailCart); setClearReason(""); }}>
              <Trash2 className="mr-2 h-4 w-4" /> Clear Cart
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Clear Cart Dialog */}
      <Dialog open={!!clearDialog} onOpenChange={() => setClearDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Clear Cart</DialogTitle>
            <DialogDescription>This will remove all items from {clearDialog?.user_name}'s cart. The user will be notified.</DialogDescription>
          </DialogHeader>
          <Textarea placeholder="Reason for clearing cart (required)..." value={clearReason} onChange={e => setClearReason(e.target.value)} className="min-h-[80px]" />
          <DialogFooter>
            <Button variant="outline" onClick={() => setClearDialog(null)}>Cancel</Button>
            <Button variant="destructive" onClick={handleClearCart} disabled={!clearReason.trim()}>
              <Trash2 className="mr-2 h-4 w-4" /> Clear Cart
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Remove Item Confirm */}
      <Dialog open={!!removeItemDialog} onOpenChange={() => setRemoveItemDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove Item</DialogTitle>
            <DialogDescription>Remove "{removeItemDialog?.item.product_name}" from this cart?</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRemoveItemDialog(null)}>Cancel</Button>
            <Button variant="destructive" onClick={handleRemoveItem}>
              <Trash2 className="mr-2 h-4 w-4" /> Remove
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
