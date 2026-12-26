import { useState, useEffect } from "react";
import OrderActivityTimeline from "@/components/orders/OrderActivityTimeline";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { Package, Eye, ChevronLeft, ChevronRight, Search, UserCheck, AlertTriangle, Phone, Mail, CheckCircle2, Archive, ArchiveRestore, Trash2, FileDown } from "lucide-react";
import { exportAdminOrderPDF } from "@/lib/admin-order-export";
import { resolveOrderSellers, type SellerInfo } from "@/hooks/useOrderSellerResolver";
import { formatDateTime } from "@/lib/formatters";
import { getAdjustedOrderFinancials } from "@/lib/order-financials";
import { getOrderItemTransportModelName } from "@/lib/order-transport";
import { createRefundLookup } from "@/lib/refund-utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { motion, AnimatePresence } from "framer-motion";
import { notifyEvent, shortOrderId } from "@/lib/notify";
import DeliveryDetails from "@/components/orders/DeliveryDetails";
import SupportBriefCard from "@/components/orders/SupportBriefCard";
import CartNoteDisplay from "@/components/orders/CartNoteDisplay";
import CommissionBreakdown from "@/components/admin/CommissionBreakdown";

interface OrderRow {
  id: string;
  user_id: string;
  market_id: string;
  market_name: string;
  status: string;
  total: number;
  payment_tx_id: string | null;
  payment_amount: number | null;
  assigned_agent_id: string | null;
  driver_id: string | null;
  transport_fee: number;
  transport_mode_name?: string | null;
  delivery_fee_status: "confirmed" | "pending_negotiation";
  delivery_fee_agreed_amount: number | null;
  agent_commission: number;
  platform_fee: number;
  cart_snapshot: any[];
  commission_snapshot: any;
  distance_cost: number;
  quantity_fee: number;
  archived_at: string | null;
  archived_by: string | null;
  archived_reason: string | null;
  created_at: string;
  updated_at: string;
  user_name: string;
  user_email: string;
  user_phone: string;
  agent_name: string | null;
}

const PAGE_SIZE = 10;

const statusColors: Record<string, string> = {
  pending_payment: "bg-amber-100 text-amber-800",
  payment_confirmed: "bg-blue-100 text-blue-800",
  assigned_to_agent: "bg-secondary/20 text-secondary-foreground",
  shopping: "bg-primary/10 text-primary",
  packed: "bg-accent/10 text-accent-foreground",
  in_delivery: "bg-purple-100 text-purple-800",
  delivered: "bg-primary/20 text-primary",
  cancelled: "bg-destructive/10 text-destructive",
};

const statusLabels: Record<string, string> = {
  pending_payment: "Pending Payment",
  payment_confirmed: "Payment Confirmed",
  assigned_to_agent: "Assigned to Agent",
  shopping: "Agent Shopping",
  packed: "Packed",
  in_delivery: "In Delivery",
  delivered: "Delivered",
  buyer_confirmed: "Buyer Confirmed",
  cancelled: "Cancelled",
};

export default function AdminOrderManagement() {
  const { user } = useAuth();
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [agents, setAgents] = useState<{ user_id: string; full_name: string; has_active_order: boolean }[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [detailOrder, setDetailOrder] = useState<OrderRow | null>(null);
  const [detailItemStatuses, setDetailItemStatuses] = useState<any[]>([]);
  const [detailRefunds, setDetailRefunds] = useState<any[]>([]);
  const [sellerProfiles, setSellerProfiles] = useState<Record<string, SellerInfo>>({});
  const [listingSellerMap, setListingSellerMap] = useState<Record<string, string>>({});
  const [assignDialog, setAssignDialog] = useState<OrderRow | null>(null);
  const [selectedAgent, setSelectedAgent] = useState("");
  const [payDialog, setPayDialog] = useState<OrderRow | null>(null);
  const [payTxId, setPayTxId] = useState("");
  const [payAmount, setPayAmount] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [agreedDeliveryFee, setAgreedDeliveryFee] = useState("");
  const [recordingDeliveryFee, setRecordingDeliveryFee] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<OrderRow | null>(null);
  const [archiveReason, setArchiveReason] = useState("");
  const [updatingArchive, setUpdatingArchive] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<OrderRow | null>(null);
  const [deleteReason, setDeleteReason] = useState("");
  const [deleteConfirmation, setDeleteConfirmation] = useState("");
  const [deletingOrder, setDeletingOrder] = useState(false);

  const recordDeliveryFee = async () => {
    if (!detailOrder) return;
    const amount = Number(agreedDeliveryFee);
    if (!Number.isSafeInteger(amount) || amount < 0) { toast.error("Enter a valid non-negative RWF amount"); return; }
    setRecordingDeliveryFee(true);
    const { error } = await supabase.rpc("record_negotiated_delivery_fee", { p_order_id: detailOrder.id, p_amount: amount });
    setRecordingDeliveryFee(false);
    if (error) { toast.error(error.message || "Could not record the agreed delivery fee"); return; }
    const updated = { ...detailOrder, transport_fee: amount, total: detailOrder.total + amount, delivery_fee_status: "confirmed" as const, delivery_fee_agreed_amount: amount };
    setDetailOrder(updated);
    setOrders(current => current.map(order => order.id === updated.id ? { ...order, ...updated } : order));
    setAgreedDeliveryFee("");
    toast.success("Agreed delivery fee recorded and order total updated");
  };

  const openPayDialog = (o: OrderRow) => {
    setPayDialog(o);
    setPayTxId(o.payment_tx_id || "");
    setPayAmount(String(o.payment_amount ?? o.total));
  };

  const handleConfirmPayment = async () => {
    if (!payDialog) return;
    const amt = Number(payAmount);
    if (!payTxId.trim()) { toast.error("Transaction ID is required"); return; }
    if (!amt || amt <= 0) { toast.error("Amount is required"); return; }
    if (amt !== payDialog.total) {
      toast.error(`Amount must match order total: ${payDialog.total.toLocaleString()} RWF`);
      return;
    }
    setConfirming(true);
    const { error } = await supabase.from("orders").update({
      status: "payment_confirmed",
      payment_tx_id: payTxId.trim(),
      payment_amount: amt,
    }).eq("id", payDialog.id);
    setConfirming(false);
    if (error) { toast.error("Failed to confirm payment"); return; }

    await logAction("payment_confirmed", payDialog.user_id, undefined, {
      order_id: payDialog.id, tx_id: payTxId.trim(), amount: amt,
    });
    await notifyEvent({
      event_key: "payment.confirmed",
      user_ids: [payDialog.user_id],
      variables: { amount: amt.toLocaleString(), order_short: shortOrderId(payDialog.id) },
      dedup_key: `payment-confirmed-${payDialog.id}`,
      url_override: "/my-orders",
    });

    toast.success("Payment confirmed");
    setPayDialog(null);
    fetchOrders();
  };

  const fetchOrders = async () => {
    setLoading(true);
    const [{ data: ordersData }, { data: profiles }, { data: roles }, { data: markets }, { data: transportModes }] = await Promise.all([
      supabase.from("orders").select("*").order("created_at", { ascending: false }),
      supabase.from("profiles").select("user_id, full_name, email, phone"),
      supabase.from("user_roles").select("user_id, role"),
      supabase.from("markets").select("id, name"),
      supabase.from("transport_modes").select("id, name"),
    ]);

    if (!ordersData) { setLoading(false); return; }

    const agentUserIds = roles?.filter((r: any) => r.role === "agent").map((r: any) => r.user_id) || [];
    const activeStatuses = ["assigned_to_agent", "shopping", "packed"];
    const agentProfiles = agentUserIds.map(uid => {
      const profile = profiles?.find((p: any) => p.user_id === uid);
      const hasActive = ordersData.some((o: any) => o.assigned_agent_id === uid && activeStatuses.includes(o.status));
      return { user_id: uid, full_name: profile?.full_name || "Agent", has_active_order: hasActive };
    });
    setAgents(agentProfiles);

    const enriched: OrderRow[] = ordersData.map((o: any) => {
      const profile = profiles?.find((p: any) => p.user_id === o.user_id);
      const agent = o.assigned_agent_id ? profiles?.find((p: any) => p.user_id === o.assigned_agent_id) : null;
      return {
        ...o,
        cart_snapshot: Array.isArray(o.cart_snapshot) ? o.cart_snapshot : [],
        transport_mode_name: transportModes?.find((mode: any) => mode.id === o.transport_mode_id)?.name || null,
        market_name: markets?.find((market: any) => market.id === o.market_id)?.name || "Unknown market",
        user_name: profile?.full_name || "Unknown",
        user_email: profile?.email || "—",
        user_phone: profile?.phone || "—",
        agent_name: agent?.full_name || null,
      };
    });
    setOrders(enriched);
    setLoading(false);
  };

  const setCustomerOrderArchived = async (order: OrderRow, archived: boolean, reason?: string) => {
    setUpdatingArchive(true);
    const { error } = await supabase.rpc("set_customer_order_archived", {
      p_order_id: order.id,
      p_archived: archived,
      p_reason: reason?.trim() || null,
    });
    setUpdatingArchive(false);
    if (error) {
      toast.error(error.message || "Could not update customer order visibility");
      return false;
    }

    const updated = {
      ...order,
      archived_at: archived ? new Date().toISOString() : null,
      archived_by: archived ? user?.id || null : null,
      archived_reason: archived ? reason?.trim() || null : null,
    };
    setOrders(current => current.map(item => item.id === order.id ? { ...item, ...updated } : item));
    setDetailOrder(current => current?.id === order.id ? { ...current, ...updated } : current);
    setArchiveTarget(null);
    setArchiveReason("");
    toast.success(archived ? "Order hidden from the customer's order history" : "Order restored to the customer's order history");
    return true;
  };

  const deleteCustomerOrder = async () => {
    if (!deleteTarget || deleteConfirmation.trim() !== "DELETE") return;
    setDeletingOrder(true);
    const { error } = await supabase.rpc("admin_delete_order", {
      p_order_id: deleteTarget.id,
      p_reason: deleteReason.trim() || null,
    });
    setDeletingOrder(false);
    if (error) { toast.error(error.message || "Could not delete the order"); return; }
    setOrders(current => current.filter(order => order.id !== deleteTarget.id));
    setDetailOrder(current => current?.id === deleteTarget.id ? null : current);
    setDeleteTarget(null);
    setDeleteReason("");
    setDeleteConfirmation("");
    toast.success("Order and its order records were permanently deleted");
  };

  useEffect(() => { fetchOrders(); }, []);

  const logAction = async (action: string, affectedUserId: string, reason?: string, details?: any) => {
    await supabase.from("admin_activity_logs").insert({
      admin_id: user!.id, action, affected_user_id: affectedUserId, reason: reason || null, details: details || null,
    });
  };

  const sendNotification = async (userId: string, title: string, message: string, url: string = "/my-orders") => {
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

  const handleAssignAgent = async () => {
    if (!assignDialog || !selectedAgent) { toast.error("Please select an agent"); return; }
    const canAssign = !assignDialog.assigned_agent_id && assignDialog.status === "payment_confirmed";
    const canReassign = !!assignDialog.assigned_agent_id && assignDialog.status === "assigned_to_agent";
    if (!canAssign && !canReassign) {
      toast.error("Confirm payment before assigning an agent. Only assigned orders can be reassigned.");
      return;
    }
    const agent = agents.find(a => a.user_id === selectedAgent);
    if (agent?.has_active_order) { toast.error("This agent has an active order."); return; }

    // Use the commission values already stored in the order (from checkout snapshot)
    // Do NOT recalculate — the commission was set at order creation time
    const snap = assignDialog.commission_snapshot || {};
    const agentCommission = snap.agent_commission ?? assignDialog.agent_commission ?? 0;
    const platformFee = snap.platform_fee ?? assignDialog.platform_fee ?? 0;

    let updateQuery = supabase.from("orders").update({
      assigned_agent_id: selectedAgent,
      status: "assigned_to_agent",
      agent_commission: agentCommission,
      platform_fee: platformFee,
    }).eq("id", assignDialog.id)
      .eq("status", assignDialog.status);
    if (canReassign) updateQuery = updateQuery.eq("assigned_agent_id", assignDialog.assigned_agent_id);
    const { data: updatedOrder, error } = await updateQuery.select("id").maybeSingle();

    if (error) { toast.error("Failed to assign agent"); return; }
    if (!updatedOrder) { toast.error("This order changed before assignment. Refresh the order and try again."); return; }
    const agentProfile = agents.find(a => a.user_id === selectedAgent);
    await logAction("order_assigned", assignDialog.user_id, undefined, { order_id: assignDialog.id, agent_id: selectedAgent });
    await sendNotification(assignDialog.user_id, "Order Assigned", `Your order has been assigned to agent ${agentProfile?.full_name || ""}.`);
    await sendNotification(selectedAgent, "New Order Assignment", `Order #${assignDialog.id.slice(0, 8)}. Total: ${assignDialog.total.toLocaleString()} RWF.`);
    // Push notifications (desktop + bg)
    await notifyEvent({
      event_key: "order.confirmed",
      user_ids: [assignDialog.user_id],
      variables: { order_short: shortOrderId(assignDialog.id) },
      dedup_key: `order-confirmed-${assignDialog.id}`,
    });
    await notifyEvent({
      event_key: "agent.assignment",
      user_ids: [selectedAgent],
      variables: {
        order_short: shortOrderId(assignDialog.id),
        total: (assignDialog.total || 0).toLocaleString(),
      },
      dedup_key: `agent-assign-${assignDialog.id}`,
    });
    toast.success("Agent assigned");
    setAssignDialog(null);
    setSelectedAgent("");
    fetchOrders();
  };

  const handleUpdateStatus = async (order: OrderRow, newStatus: string) => {
    const { error } = await supabase.from("orders").update({ status: newStatus }).eq("id", order.id);
    if (error) { toast.error("Failed to update status"); return; }
    await logAction("order_status_change", order.user_id, undefined, { order_id: order.id, old_status: order.status, new_status: newStatus });
    await sendNotification(order.user_id, "Order Updated", `Your order status: ${statusLabels[newStatus] || newStatus}`);
    await notifyEvent({
      event_key: "order.status_changed",
      user_ids: [order.user_id],
      include_roles: ["order_support"],
      variables: { order_short: shortOrderId(order.id), status: statusLabels[newStatus] || newStatus },
      dedup_key: `order-status-${order.id}-${newStatus}`,
    });
    toast.success(`Status updated to ${statusLabels[newStatus]}`);
    fetchOrders();
    if (detailOrder?.id === order.id) setDetailOrder(prev => prev ? { ...prev, status: newStatus } : null);
  };

  const openDetail = async (order: OrderRow) => {
    setDetailOrder(order);
    setAgreedDeliveryFee(order.delivery_fee_agreed_amount == null ? "" : String(order.delivery_fee_agreed_amount));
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

  const getOrderAdjusted = (order: OrderRow) => {
    const refundLookup = createRefundLookup(detailRefunds, detailItemStatuses);
    const adjusted = getAdjustedOrderFinancials(order, [
      ...detailRefunds.flatMap((r: any) => r.refund_items || []),
      ...detailItemStatuses.filter((s: any) => s.status === "not_available"),
    ]);
    return { adjusted, refundLookup };
  };

  const getGroupedItems = (order: OrderRow) => {
    const { adjusted } = getOrderAdjusted(order);

    const grouped: Record<string, { sellerName: string; sellerPhone: string; sellerEmail: string; items: any[]; sellerTotal: number; refundTotal: number; commissionTotal: number }> = {};
    adjusted.items.forEach((item: any) => {
      const sellerId = item.sellerId || listingSellerMap[item.productId] || "unknown";
      if (!grouped[sellerId]) {
        const sp = sellerProfiles[sellerId];
        const fallback = sellerId && sellerId !== "unknown" ? "Seller" : "Seller (unassigned)";
        grouped[sellerId] = { sellerName: sp?.full_name || fallback, sellerPhone: sp?.phone || "", sellerEmail: sp?.email || "", items: [], sellerTotal: 0, refundTotal: 0, commissionTotal: 0 };
      }
      grouped[sellerId].items.push({
        product_name: item.productName,
        variation_id: item.variationId,
        quantity: item.quantity,
        sellerPrice: item.sellerPrice,
        buyerPrice: item.buyerPrice,
        isRefunded: item.isRefunded,
        refundAmt: item.refundAmt,
        commissionTotal: item.commissionTotal,
        note: item.note || item.raw?.note || null,
      });
      if (!item.isRefunded) {
        grouped[sellerId].sellerTotal += item.sellerLineTotal;
        grouped[sellerId].commissionTotal += item.commissionTotal;
      } else {
        grouped[sellerId].refundTotal += item.refundAmt;
      }
    });
    return { grouped, adjusted };
  };

  const filtered = orders.filter(o => {
    if (!search) return true;
    const s = search.toLowerCase();
    return o.user_name.toLowerCase().includes(s) || o.user_email.toLowerCase().includes(s) || o.id.includes(s) || o.market_id.toLowerCase().includes(s) || o.status.includes(s);
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  if (loading) return <div className="flex items-center justify-center py-20"><div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" /></div>;

  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} placeholder="Search orders..." className="pl-10" />
        </div>
        <span className="text-sm text-muted-foreground">{filtered.length} order{filtered.length !== 1 ? "s" : ""}</span>
      </div>

      <div className="overflow-x-auto rounded-xl border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/50">
              <th className="px-4 py-3 text-left font-semibold text-foreground">Order ID</th>
              <th className="px-4 py-3 text-left font-semibold text-foreground">Buyer</th>
              <th className="px-4 py-3 text-left font-semibold text-foreground">Total</th>
              <th className="px-4 py-3 text-left font-semibold text-foreground">Fees</th>
              <th className="px-4 py-3 text-left font-semibold text-foreground">Status</th>
              <th className="px-4 py-3 text-left font-semibold text-foreground">Agent</th>
              <th className="px-4 py-3 text-left font-semibold text-foreground">Date</th>
              <th className="px-4 py-3 text-right font-semibold text-foreground">Actions</th>
            </tr>
          </thead>
          <tbody>
            <AnimatePresence>
              {paginated.map(o => (
                <motion.tr key={o.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="border-b hover:bg-muted/30 transition-colors">
                  <td className="px-4 py-3 font-mono text-xs text-foreground">#{o.id.slice(0, 8)}{o.archived_at && <span className="ml-2 rounded bg-muted px-1.5 py-0.5 font-sans text-[10px] text-muted-foreground">Hidden from customer</span>}</td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-foreground">{o.user_name}</p>
                    <p className="text-xs text-muted-foreground">{o.user_email}</p>
                  </td>
                  <td className="px-4 py-3 font-semibold text-foreground">{o.total.toLocaleString()} RWF</td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {o.platform_fee > 0 && <div>Platform: {o.platform_fee.toLocaleString()}</div>}
                    {o.agent_commission > 0 && <div>Agent: {o.agent_commission.toLocaleString()}</div>}
                    {o.transport_fee > 0 && <div>Transport: {o.transport_fee.toLocaleString()}</div>}
                    {o.platform_fee === 0 && o.agent_commission === 0 && o.transport_fee === 0 && "—"}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${statusColors[o.status] || "bg-muted text-muted-foreground"}`}>
                      {statusLabels[o.status] || o.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{o.agent_name || "—"}</td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{formatDateTime(o.created_at)}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => openDetail(o)} title="View">
                        <Eye className="h-4 w-4" />
                      </Button>
                      <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive" onClick={() => { setDeleteTarget(o); setDeleteReason(""); setDeleteConfirmation(""); }} title="Delete order permanently" aria-label={`Delete order ${o.id}`}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                      {o.status === "pending_payment" && (
                        <Button size="icon" variant="ghost" className="h-8 w-8 text-emerald-600" onClick={() => openPayDialog(o)} title="Confirm Payment">
                          <CheckCircle2 className="h-4 w-4" />
                        </Button>
                      )}
                      {!o.assigned_agent_id && o.status === "payment_confirmed" && (
                        <Button size="icon" variant="ghost" className="h-8 w-8 text-primary" onClick={() => { setAssignDialog(o); setSelectedAgent(""); }} title="Assign Agent">
                          <UserCheck className="h-4 w-4" />
                        </Button>
                      )}
                      {o.assigned_agent_id && o.status === "assigned_to_agent" && (
                        <Button size="icon" variant="ghost" className="h-8 w-8 text-amber-600" onClick={() => { setAssignDialog(o); setSelectedAgent(""); }} title="Reassign Agent">
                          <UserCheck className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </td>
                </motion.tr>
              ))}
            </AnimatePresence>
            {paginated.length === 0 && (
              <tr><td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">No orders found</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="mt-4 flex items-center justify-between">
          <span className="text-sm text-muted-foreground">Page {page} of {totalPages}</span>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(p => p - 1)}><ChevronLeft className="h-4 w-4 mr-1" /> Previous</Button>
            <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>Next <ChevronRight className="h-4 w-4 ml-1" /></Button>
          </div>
        </div>
      )}

      {/* Order Detail Dialog — Grouped by Seller with Seller Contact */}
      <Dialog open={!!detailOrder} onOpenChange={() => setDetailOrder(null)}>
        <DialogContent className="w-[calc(100vw-1rem)] max-w-5xl max-h-[calc(100dvh-1rem)] overflow-x-hidden overflow-y-auto p-3 sm:p-6">
          <DialogHeader>
            <DialogTitle>Order #{detailOrder?.id.slice(0, 8)}</DialogTitle>
            <DialogDescription>{detailOrder?.user_name} — {detailOrder?.market_name}</DialogDescription>
          </DialogHeader>
          {detailOrder && (() => {
            const { grouped, adjusted } = getGroupedItems(detailOrder);
            const totalRefunds = adjusted.refundTotal;
            const adjustedTotalCommission = adjusted.totalCommission;
            const adjustedAgentCommission = adjusted.agentCommission;
            const adjustedPlatformFee = adjusted.platformFee;

            return (
              <div className="min-w-0 space-y-4">
                <div className="grid min-w-0 grid-cols-1 gap-2 text-sm sm:grid-cols-2 sm:gap-3">
                  <div><span className="text-muted-foreground">Market:</span> <span className="text-foreground ml-1">{detailOrder.market_name}</span></div>
                  <div><span className="text-muted-foreground">Status:</span> <span className={`ml-1 rounded-full px-2 py-0.5 text-xs font-medium ${statusColors[detailOrder.status]}`}>{statusLabels[detailOrder.status]}</span></div>
                  {detailOrder.archived_at && <div className="col-span-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950"><p className="font-medium">Hidden from customer order history</p>{detailOrder.archived_reason && <p className="mt-1 text-xs">Reason: {detailOrder.archived_reason}</p>}</div>}
                  <div><span className="text-muted-foreground">Total:</span> <span className="font-bold text-foreground ml-1">{detailOrder.total.toLocaleString()} RWF</span></div>
                  <div><span className="text-muted-foreground">Commission Mode:</span> <span className="text-foreground ml-1 text-xs">{(detailOrder.commission_snapshot as any)?.commission_mode || "—"}</span></div>
                  <div><span className="text-muted-foreground">Total Commission:</span> <span className="text-primary font-semibold ml-1">{adjustedTotalCommission.toLocaleString()} RWF</span></div>
                  <div><span className="text-muted-foreground">Platform Fee:</span> <span className="text-foreground ml-1">{adjustedPlatformFee.toLocaleString()} RWF</span></div>
                  <div><span className="text-muted-foreground">Agent Commission:</span> <span className="text-foreground ml-1">{adjustedAgentCommission.toLocaleString()} RWF</span></div>
                  <div><span className="text-muted-foreground">Transport Fee:</span> <span className="text-foreground ml-1">{detailOrder.transport_fee.toLocaleString()} RWF</span></div>
                  <div><span className="text-muted-foreground">Main Transport Model:</span> <span className="text-foreground ml-1">{detailOrder.transport_mode_name || "Not recorded"}</span></div>
                  {detailOrder.delivery_fee_status === "pending_negotiation" ? (
                    <div className="col-span-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-amber-950">
                      <p className="text-sm font-medium">Delivery fee pending agreement</p>
                      <p className="mb-2 text-xs">Record the amount agreed with the buyer. This updates the order's historical total.</p>
                      <div className="flex gap-2">
                        <Input type="number" min="0" step="1" value={agreedDeliveryFee} onChange={event => setAgreedDeliveryFee(event.target.value)} placeholder="Agreed amount (RWF)" />
                        <Button onClick={() => void recordDeliveryFee()} disabled={recordingDeliveryFee}>{recordingDeliveryFee ? "Saving…" : "Record agreed fee"}</Button>
                      </div>
                    </div>
                  ) : detailOrder.delivery_fee_agreed_amount != null ? (
                    <div className="col-span-2 text-sm"><span className="text-muted-foreground">Agreed delivery fee:</span> <span className="font-medium">{detailOrder.delivery_fee_agreed_amount.toLocaleString()} RWF</span></div>
                  ) : null}
                  {(detailOrder.distance_cost > 0 || detailOrder.quantity_fee > 0) && (
                    <div className="text-xs text-muted-foreground">Distance: {(detailOrder.distance_cost || 0).toLocaleString()} + Qty: {(detailOrder.quantity_fee || 0).toLocaleString()}</div>
                  )}
                  <div><span className="text-muted-foreground">Payment ID:</span> <span className="font-mono text-foreground ml-1">{detailOrder.payment_tx_id || "—"}</span></div>
                  <div><span className="text-muted-foreground">Agent:</span> <span className="text-foreground ml-1">{detailOrder.agent_name || "Not assigned"}</span></div>
                </div>

                {(detailOrder.status === "payment_confirmed" && !detailOrder.assigned_agent_id)
                  || (detailOrder.status === "assigned_to_agent" && !!detailOrder.assigned_agent_id) ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/20 p-3">
                    <p className="text-sm text-muted-foreground">{detailOrder.assigned_agent_id ? `Currently assigned to ${detailOrder.agent_name || "an agent"}.` : "This order is ready for agent assignment."}</p>
                    <Button onClick={() => { setAssignDialog(detailOrder); setSelectedAgent(""); setDetailOrder(null); }}>
                      <UserCheck className="mr-2 h-4 w-4" />{detailOrder.assigned_agent_id ? "Reassign Agent" : "Assign Agent"}
                    </Button>
                  </div>
                ) : detailOrder.status === "pending_payment" && !detailOrder.assigned_agent_id ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3">
                    <p className="text-sm text-amber-900">Confirm payment before assigning an agent.</p>
                    <Button variant="outline" onClick={() => { openPayDialog(detailOrder); setDetailOrder(null); }}>
                      <CheckCircle2 className="mr-2 h-4 w-4" />Confirm Payment
                    </Button>
                  </div>
                ) : null}

                <SupportBriefCard
                  brief={(detailOrder as any).support_brief}
                  at={(detailOrder as any).support_brief_at}
                />

                <DeliveryDetails
                  address={(detailOrder as any).delivery_address}
                  order={detailOrder as any}
                  description={(detailOrder as any).delivery_description}
                  distanceKm={(detailOrder as any).delivery_distance_km}
                  defaultExpanded
                />


                {/* Products grouped by seller */}
                <div>
                  <h4 className="font-semibold text-foreground mb-2">Products by Seller</h4>
                  {Object.entries(grouped).map(([sellerId, group]) => (
                    <div key={sellerId} className="rounded-xl border p-3 mb-3">
                      <div className="mb-2">
                        <h5 className="font-semibold text-sm text-foreground">{group.sellerName}</h5>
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
                      <div className="space-y-2">
                        {group.items.map((item: any, i: number) => (
                          <div key={i} className={`flex items-center justify-between rounded-lg border p-2 ${item.isRefunded ? "bg-destructive/5" : ""}`}>
                            <div>
                              <p className="font-medium text-foreground text-sm">{item.product_name}</p>
                              <p className="text-xs text-muted-foreground">
                                {item.quantity || 1} × Seller: {item.sellerPrice?.toLocaleString()} RWF
                                {item.buyerPrice !== item.sellerPrice && <> | Buyer: {item.buyerPrice?.toLocaleString()} RWF</>}
                              </p>
                              <p className="text-xs text-muted-foreground">Transport model: {getOrderItemTransportModelName(detailOrder, item.variation_id) || "Not recorded"}</p>
                              <CartNoteDisplay note={item.note} />
                            </div>
                            <div className="text-right">
                              <span className={`font-semibold text-sm ${item.isRefunded ? "text-destructive line-through" : "text-foreground"}`}>{((item.quantity || 1) * item.sellerPrice).toLocaleString()} RWF</span>
                              {item.buyerPrice !== item.sellerPrice && <p className={`text-xs ${item.isRefunded ? "text-destructive line-through" : "text-primary"}`}>Buyer: {((item.quantity || 1) * item.buyerPrice).toLocaleString()} RWF</p>}
                              {item.isRefunded && <p className="text-xs text-destructive">Refunded: -{item.refundAmt.toLocaleString()}</p>}
                            </div>
                          </div>
                        ))}
                      </div>
                      <div className="mt-2 flex justify-between text-xs">
                        <span>Seller Total: <strong>{group.sellerTotal.toLocaleString()} RWF</strong></span>
                        {group.refundTotal > 0 && <span className="text-destructive">-{group.refundTotal.toLocaleString()} RWF</span>}
                      </div>
                    </div>
                  ))}
                </div>

                {totalRefunds > 0 && (
                  <div className="rounded-lg border border-destructive/20 bg-destructive/5 p-3">
                    <p className="text-sm text-destructive font-semibold">Total Refunds: {totalRefunds.toLocaleString()} RWF</p>
                  </div>
                )}

                <div>
                  <h4 className="font-semibold text-foreground mb-2">Update Status</h4>
                  <Select value={detailOrder.status} onValueChange={(v) => handleUpdateStatus(detailOrder, v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {Object.entries(statusLabels).map(([k, v]) => (
                        <SelectItem key={k} value={k}>{v}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <h4 className="font-semibold text-foreground mb-2">Commission breakdown</h4>
                  <CommissionBreakdown
                    appliedRules={(detailOrder.commission_snapshot as any)?.applied_rules}
                    fallbackMode={(detailOrder.commission_snapshot as any)?.commission_mode}
                    fallbackMethod={(detailOrder.commission_snapshot as any)?.calculation_method}
                  />
                </div>

                <div>
                  <h4 className="font-semibold text-foreground mb-3">Order tracking history</h4>
                  <OrderActivityTimeline orderId={detailOrder.id} />
                </div>
              </div>
            );
          })()}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDetailOrder(null)}>Close</Button>
            {detailOrder && <Button variant="outline" onClick={() => exportAdminOrderPDF(detailOrder as OrderRow & Record<string, unknown>)}>
              <FileDown className="mr-2 h-4 w-4" /> Export full order PDF
            </Button>}
            {detailOrder && (detailOrder.archived_at ? (
              <Button variant="outline" disabled={updatingArchive} onClick={() => void setCustomerOrderArchived(detailOrder, false)}>
                <ArchiveRestore className="mr-2 h-4 w-4" /> Restore for customer
              </Button>
            ) : (
              <Button variant="destructive" disabled={updatingArchive} onClick={() => { setArchiveTarget(detailOrder); setArchiveReason(""); setDetailOrder(null); }}>
                <Archive className="mr-2 h-4 w-4" /> Hide from customer
              </Button>
            ))}
            {detailOrder && <Button variant="destructive" onClick={() => { setDeleteTarget(detailOrder); setDeleteReason(""); setDeleteConfirmation(""); setDetailOrder(null); }}>
              <Trash2 className="mr-2 h-4 w-4" /> Delete order permanently
            </Button>}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!archiveTarget} onOpenChange={(open) => { if (!open && !updatingArchive) setArchiveTarget(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hide order from customer?</DialogTitle>
            <DialogDescription>
              Order #{archiveTarget?.id.slice(0, 8)} will disappear from the customer&apos;s order history. Payment, refund, and reconciliation records remain available to admins. You can restore the order later.
            </DialogDescription>
          </DialogHeader>
          <Input aria-label="Archive reason" value={archiveReason} onChange={event => setArchiveReason(event.target.value.slice(0, 500))} placeholder="Reason for hiding this order" maxLength={500} />
          <DialogFooter>
            <Button variant="outline" disabled={updatingArchive} onClick={() => setArchiveTarget(null)}>Cancel</Button>
            <Button variant="destructive" disabled={updatingArchive || !archiveReason.trim()} onClick={() => archiveTarget && void setCustomerOrderArchived(archiveTarget, true, archiveReason)}>
              <Archive className="mr-2 h-4 w-4" /> {updatingArchive ? "Hiding…" : "Hide order"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!deleteTarget} onOpenChange={(open) => { if (!open && !deletingOrder) { setDeleteTarget(null); setDeleteReason(""); setDeleteConfirmation(""); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Permanently delete this order?</DialogTitle>
            <DialogDescription>
              Order #{deleteTarget?.id.slice(0, 8)}, its item statuses, refund records, and order activity history will be deleted. This cannot be undone. A minimal administrator audit entry will remain.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Input aria-label="Deletion reason (optional)" value={deleteReason} onChange={event => setDeleteReason(event.target.value.slice(0, 500))} placeholder="Reason for deletion (optional)" maxLength={500} />
            <div><label htmlFor="delete-order-confirm" className="text-sm font-medium">Type DELETE to confirm</label><Input id="delete-order-confirm" value={deleteConfirmation} onChange={event => setDeleteConfirmation(event.target.value)} autoComplete="off" className="mt-1" /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" disabled={deletingOrder} onClick={() => setDeleteTarget(null)}>Cancel</Button>
            <Button variant="destructive" disabled={deletingOrder || deleteConfirmation.trim() !== "DELETE"} onClick={() => void deleteCustomerOrder()}>
              <Trash2 className="mr-2 h-4 w-4" /> {deletingOrder ? "Deleting…" : "Delete order permanently"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Assign Agent Dialog */}
      <Dialog open={!!assignDialog} onOpenChange={() => setAssignDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Assign Agent</DialogTitle>
            <DialogDescription>Select a market agent for order #{assignDialog?.id.slice(0, 8)}.</DialogDescription>
          </DialogHeader>
          <Select value={selectedAgent} onValueChange={setSelectedAgent}>
            <SelectTrigger><SelectValue placeholder="Select agent..." /></SelectTrigger>
            <SelectContent>
              {agents.map(a => (
                <SelectItem key={a.user_id} value={a.user_id} disabled={a.has_active_order}>
                  {a.full_name} {a.has_active_order ? "(busy)" : ""}
                </SelectItem>
              ))}
              {agents.length === 0 && <SelectItem value="" disabled>No agents available</SelectItem>}
            </SelectContent>
          </Select>
          {selectedAgent && agents.find(a => a.user_id === selectedAgent)?.has_active_order && (
            <div className="flex items-center gap-2 text-sm text-amber-600">
              <AlertTriangle className="h-4 w-4" />
              This agent has an active order.
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setAssignDialog(null)}>Cancel</Button>
            <Button onClick={handleAssignAgent} disabled={!selectedAgent || agents.find(a => a.user_id === selectedAgent)?.has_active_order}>
              <UserCheck className="mr-2 h-4 w-4" /> Assign
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirm Payment Dialog */}
      <Dialog open={!!payDialog} onOpenChange={(o) => !o && setPayDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm Payment</DialogTitle>
            <DialogDescription>
              Verify the Mobile Money transaction for order #{payDialog?.id.slice(0, 8)}.
              Total to receive: <strong>{payDialog?.total.toLocaleString()} RWF</strong>
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <label className="text-xs font-medium text-muted-foreground">Transaction ID</label>
              <Input value={payTxId} onChange={(e) => setPayTxId(e.target.value)} placeholder="MoMo transaction ID" className="mt-1" />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Amount Received (RWF)</label>
              <Input type="number" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} className="mt-1" />
              {payDialog && Number(payAmount) !== payDialog.total && (
                <p className="mt-1 text-xs text-destructive">
                  Must equal order total: {payDialog.total.toLocaleString()} RWF
                </p>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPayDialog(null)}>Cancel</Button>
            <Button onClick={handleConfirmPayment} disabled={confirming}>
              <CheckCircle2 className="mr-2 h-4 w-4" /> {confirming ? "Confirming…" : "Confirm Payment"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
