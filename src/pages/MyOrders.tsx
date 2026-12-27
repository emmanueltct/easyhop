import { useState, useEffect, useCallback } from "react";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import PageIntro from "@/components/shared/PageIntro";
import EmptyState from "@/components/shared/EmptyState";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { ShoppingBag, Eye, CheckCircle, ChevronLeft, ChevronRight, MapPin, XCircle, Phone, Store, Loader2, FileSpreadsheet, Truck, Home } from "lucide-react";
import OrderActivityTimeline from "@/components/orders/OrderActivityTimeline";
import { formatDateTime } from "@/lib/formatters";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { motion } from "framer-motion";
import { notifyEvent, shortOrderId } from "@/lib/notify";
import DeliveryDetails from "@/components/orders/DeliveryDetails";
import OrderRefundSummary from "@/components/orders/OrderRefundSummary";
import { useOrderRefunds } from "@/hooks/useOrderRefunds";
import BuyerPurchaseReport from "@/components/reports/BuyerPurchaseReport";
import Seo from "@/components/seo/Seo";
import { useItemImages } from "@/hooks/useItemImages";
import CartNoteDisplay from "@/components/orders/CartNoteDisplay";
import { getOrderItemTransportModelName } from "@/lib/order-transport";

const statusLabels: Record<string, string> = {
  pending_payment: "Pending Payment", payment_confirmed: "Payment Confirmed",
  assigned_to_agent: "Assigned to Agent", shopping: "Agent Shopping",
  packed: "Packed", in_delivery: "In Delivery", delivered: "Delivered",
  buyer_confirmed: "Received ✓", cancelled: "Cancelled",
};
const statusColors: Record<string, string> = {
  pending_payment: "bg-muted text-foreground ring-1 ring-border",
  payment_confirmed: "bg-accent text-accent-foreground",
  assigned_to_agent: "bg-accent text-accent-foreground",
  shopping: "bg-primary/10 text-primary",
  packed: "bg-secondary/15 text-primary",
  in_delivery: "bg-primary text-primary-foreground",
  delivered: "bg-secondary/15 text-primary",
  buyer_confirmed: "bg-primary text-primary-foreground",
  cancelled: "bg-destructive/10 text-destructive",
};

const trackingStages = [
  { label: "Confirmed", icon: CheckCircle, done: (s: string) => ["payment_confirmed", "assigned_to_agent", "shopping", "packed", "in_delivery", "delivered", "buyer_confirmed"].includes(s) },
  { label: "Shopping", icon: Store, done: (s: string) => ["shopping", "packed", "in_delivery", "delivered", "buyer_confirmed"].includes(s) },
  { label: "On the way", icon: Truck, done: (s: string) => ["in_delivery", "delivered", "buyer_confirmed"].includes(s) },
  { label: "Delivered", icon: Home, done: (s: string) => ["delivered", "buyer_confirmed"].includes(s) },
];

const MyOrders = () => {
  const { user } = useAuth();
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [detailOrder, setDetailOrder] = useState<any>(null);
  const [detailSellers, setDetailSellers] = useState<Record<string, { full_name: string; phone: string }>>({});
  const [detailSellerMap, setDetailSellerMap] = useState<Record<string, string>>({});
  const [page, setPage] = useState(1);
  const [actionLoading, setActionLoading] = useState<Record<string, "confirm" | "cancel" | null>>({});
  const PAGE_SIZE = 10;
  const detailRefunds = useOrderRefunds(detailOrder?.id);

  const fetchOrders = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const [{ data }, { data: transportModes }] = await Promise.all([
      supabase.from("orders").select("*").eq("user_id", user.id).is("archived_at", null).order("created_at", { ascending: false }),
      supabase.from("transport_modes").select("id, name"),
    ]);
    setOrders((data || []).map((o: any) => ({
      ...o,
      cart_snapshot: Array.isArray(o.cart_snapshot) ? o.cart_snapshot : [],
      transport_mode_name: transportModes?.find((mode: any) => mode.id === o.transport_mode_id)?.name || null,
    })));
    setLoading(false);
  }, [user]);

  useEffect(() => { void fetchOrders(); }, [fetchOrders]);

  const openDetail = async (order: any) => {
    setDetailOrder(order);
    // Resolve sellers for this order's products
    const cartItems = Array.isArray(order.cart_snapshot) ? order.cart_snapshot : [];
    const productIds = [...new Set(cartItems.map((ci: any) => ci.product_id).filter(Boolean))] as string[];
    const lsMap: Record<string, string> = {};
    if (productIds.length > 0) {
      const { data: listings } = await supabase
        .from("product_market_listings")
        .select("product_id, seller_id")
        .in("product_id", productIds)
        .eq("market_id", order.market_id);
      (listings || []).forEach((l: any) => { lsMap[l.product_id] = l.seller_id; });
    }
    setDetailSellerMap(lsMap);

    const allSellerIds = [...new Set(Object.values(lsMap))];
    if (allSellerIds.length > 0) {
      const { data: profiles } = await supabase.from("profiles").select("user_id, full_name, phone").in("user_id", allSellerIds);
      const sm: Record<string, { full_name: string; phone: string }> = {};
      (profiles || []).forEach((p: any) => { sm[p.user_id] = { full_name: p.full_name || "Seller", phone: p.phone || "" }; });
      setDetailSellers(sm);
    } else {
      setDetailSellers({});
    }
  };

  const handleConfirmReceipt = async (order: any) => {
    setActionLoading((s) => ({ ...s, [order.id]: "confirm" }));
    const { error } = await supabase.from("orders").update({ status: "buyer_confirmed" }).eq("id", order.id);
    if (error) {
      setActionLoading((s) => ({ ...s, [order.id]: null }));
      toast.error("Failed to confirm");
      return;
    }
    await notifyEvent({
      event_key: "order.buyer_confirmed",
      user_ids: [order.user_id],
      variables: { order_short: shortOrderId(order.id) },
      dedup_key: `buyer-confirmed-${order.id}`,
    });
    toast.success("Order receipt confirmed! Thank you.");
    setActionLoading((s) => ({ ...s, [order.id]: null }));
    fetchOrders();
    if (detailOrder?.id === order.id) setDetailOrder(null);
  };

  const handleCancelOrder = async (order: any) => {
    if (order.status !== "pending_payment" && order.status !== "payment_confirmed") {
      toast.error("Can only cancel orders before shopping starts");
      return;
    }
    setActionLoading((s) => ({ ...s, [order.id]: "cancel" }));
    const { error } = await supabase.from("orders").update({ status: "cancelled" }).eq("id", order.id);
    if (error) {
      setActionLoading((s) => ({ ...s, [order.id]: null }));
      toast.error("Failed to cancel order");
      return;
    }
    await notifyEvent({
      event_key: "order.cancelled",
      user_ids: [order.user_id],
      variables: { order_short: shortOrderId(order.id) },
      dedup_key: `cancelled-${order.id}`,
    });
    toast.success("Order cancelled");
    setActionLoading((s) => ({ ...s, [order.id]: null }));
    fetchOrders();
    if (detailOrder?.id === order.id) setDetailOrder(null);
  };

  const totalPages = Math.max(1, Math.ceil(orders.length / PAGE_SIZE));
  const paginated = orders.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const getDetailImage = useItemImages(detailOrder && Array.isArray(detailOrder.cart_snapshot) ? detailOrder.cart_snapshot : []);

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col bg-background pb-20 md:pb-0">
        <Header />
        <main className="container flex flex-1 items-center justify-center py-8">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" role="status" aria-label="Loading orders" />
        </main>
        <Footer />
      </div>
    );
  }

  // Group cart items by seller for the detail view
  const getGroupedItems = (order: any) => {
    const cartItems = Array.isArray(order.cart_snapshot) ? order.cart_snapshot : [];
    const grouped: Record<string, { sellerName: string; sellerPhone: string; items: any[] }> = {};
    cartItems.forEach((ci: any) => {
      const sellerId = ci.seller_id || detailSellerMap[ci.product_id] || "unknown";
      if (!grouped[sellerId]) {
        const sp = detailSellers[sellerId];
        grouped[sellerId] = { sellerName: sp?.full_name || "Seller", sellerPhone: sp?.phone || "", items: [] };
      }
      grouped[sellerId].items.push(ci);
    });
    return grouped;
  };

  return (
    <div className="flex min-h-screen flex-col bg-background pb-20 md:pb-0">
      <Seo title="My Orders" description="Track and confirm your SokoFresh orders." path="/my-orders" noindex />
      <Header />
      <main className="container flex-1 py-6 sm:py-8">
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
          <PageIntro
            eyebrow="Order history"
            title="My orders"
            description="Track deliveries, review past purchases and confirm when your order arrives."
            icon={ShoppingBag}
          />
        </motion.div>

        <Tabs defaultValue="orders" className="mt-6 space-y-4">
          <TabsList className="h-11 rounded-full border border-border/70 bg-card p-1 shadow-soft">
            <TabsTrigger value="orders" className="gap-2 rounded-full px-4 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-soft">
              <ShoppingBag className="h-4 w-4" /> Orders
            </TabsTrigger>
            <TabsTrigger value="report" className="gap-2 rounded-full px-4 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-soft">
              <FileSpreadsheet className="h-4 w-4" /> Purchases report
            </TabsTrigger>
          </TabsList>

          <TabsContent value="orders" className="space-y-4">
            {/* Mobile card list */}
            <div className="space-y-3 md:hidden">
              {paginated.length === 0 && (
                <EmptyState icon={ShoppingBag} title="No orders yet" description="When you place an order, you can track it right here." />
              )}
              {paginated.map((o) => {
                const al = actionLoading[o.id];
                return (
                  <motion.div
                    key={o.id}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="rounded-2xl border border-border/70 bg-card p-4 shadow-soft"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-mono text-[11px] font-medium text-muted-foreground">#{o.id.slice(0, 8)}</div>
                        <div className="mt-1 text-lg font-extrabold tracking-tight text-foreground">
                          {o.total?.toLocaleString()} RWF
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${
                          statusColors[o.status] || "bg-muted text-muted-foreground"
                        }`}
                      >
                        {statusLabels[o.status] || o.status}
                      </span>
                    </div>
                    <div className="mt-2 text-xs text-muted-foreground">{formatDateTime(o.created_at)}</div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button size="sm" variant="outline" className="flex-1 rounded-xl" onClick={() => openDetail(o)}>
                        <Eye className="h-3.5 w-3.5" /> Details
                      </Button>
                      {o.status === "delivered" && (
                        <Button
                          size="sm"
                          variant="default"
                          className="flex-1 rounded-xl"
                          disabled={al === "confirm"}
                          onClick={() => handleConfirmReceipt(o)}
                        >
                          {al === "confirm" ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <CheckCircle className="h-3.5 w-3.5" />
                          )}
                          Confirm
                        </Button>
                      )}
                      {(o.status === "pending_payment" || o.status === "payment_confirmed") && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="flex-1 rounded-xl text-destructive hover:border-destructive/40 hover:bg-destructive/5 hover:text-destructive"
                          disabled={al === "cancel"}
                          onClick={() => handleCancelOrder(o)}
                        >
                          {al === "cancel" ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <XCircle className="h-3.5 w-3.5" />
                          )}
                          Cancel
                        </Button>
                      )}
                    </div>
                  </motion.div>
                );
              })}
            </div>

            {/* Desktop table */}
            <div className="hidden overflow-hidden rounded-2xl border border-border/70 bg-card shadow-soft md:block">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border/70 bg-muted/50">
                      <th className="px-5 py-3.5 text-left text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">Order</th>
                      <th className="px-5 py-3.5 text-left text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">Total</th>
                      <th className="px-5 py-3.5 text-left text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">Status</th>
                      <th className="px-5 py-3.5 text-left text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">Date &amp; Time</th>
                      <th className="px-5 py-3.5 text-right text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginated.map(o => {
                      const al = actionLoading[o.id];
                      return (
                        <motion.tr key={o.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="border-b border-border/60 transition-colors last:border-0 hover:bg-accent/30">
                          <td className="px-5 py-4 font-mono text-xs text-muted-foreground">#{o.id.slice(0, 8)}</td>
                          <td className="px-5 py-4 font-bold text-foreground">{o.total?.toLocaleString()} RWF{o.delivery_fee_status === "pending_negotiation" && <span className="mt-1 block text-[10px] font-normal text-primary">Provisional · delivery fee pending</span>}</td>
                          <td className="px-5 py-4">
                            <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusColors[o.status] || "bg-muted text-muted-foreground"}`}>
                              {statusLabels[o.status] || o.status}
                            </span>
                          </td>
                          <td className="px-5 py-4 text-xs text-muted-foreground">{formatDateTime(o.created_at)}</td>
                          <td className="px-5 py-4">
                            <div className="flex items-center justify-end gap-1.5">
                              <Button size="icon" variant="ghost" className="h-8 w-8 rounded-lg" onClick={() => openDetail(o)} aria-label={`View order ${o.id.slice(0, 8)}`}>
                                <Eye className="h-4 w-4" />
                              </Button>
                              {o.status === "delivered" && (
                                <Button size="sm" variant="default" className="h-8 rounded-lg text-xs" disabled={al === "confirm"} onClick={() => handleConfirmReceipt(o)}>
                                  {al === "confirm" ? <Loader2 className="h-3 w-3 animate-spin" /> : <CheckCircle className="h-3 w-3" />} Confirm Received
                                </Button>
                              )}
                              {(o.status === "pending_payment" || o.status === "payment_confirmed") && (
                                <Button size="sm" variant="outline" className="h-8 rounded-lg text-xs text-destructive hover:border-destructive/40 hover:bg-destructive/5 hover:text-destructive" disabled={al === "cancel"} onClick={() => handleCancelOrder(o)}>
                                  {al === "cancel" ? <Loader2 className="h-3 w-3 animate-spin" /> : <XCircle className="h-3 w-3" />} Cancel
                                </Button>
                              )}
                            </div>
                          </td>
                        </motion.tr>
                      );
                    })}
                    {paginated.length === 0 && (
                      <tr><td colSpan={5} className="px-4 py-12 text-center text-muted-foreground">No orders yet</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {totalPages > 1 && (
              <div className="mt-4 flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Page {page} of {totalPages}</span>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" className="rounded-xl" disabled={page <= 1} onClick={() => setPage(p => p - 1)} aria-label="Previous page"><ChevronLeft className="h-4 w-4" /></Button>
                  <Button size="sm" variant="outline" className="rounded-xl" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)} aria-label="Next page"><ChevronRight className="h-4 w-4" /></Button>
                </div>
              </div>
            )}
          </TabsContent>

          <TabsContent value="report">
            <BuyerPurchaseReport />
          </TabsContent>
        </Tabs>
      </main>
      <Footer />

      <Dialog open={!!detailOrder} onOpenChange={() => setDetailOrder(null)}>
        <DialogContent className="max-h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] max-w-3xl overflow-x-hidden overflow-y-auto rounded-2xl p-3 sm:p-6">
          <DialogHeader>
            <DialogTitle>Order #{detailOrder?.id.slice(0, 8)}</DialogTitle>
            <DialogDescription>Placed on {detailOrder && new Date(detailOrder.created_at).toLocaleString()}</DialogDescription>
          </DialogHeader>
          {detailOrder && (() => {
            const grouped = getGroupedItems(detailOrder);

            return (
              <div className="min-w-0 space-y-4">
                <div className="overflow-hidden rounded-2xl bg-gradient-to-br from-primary to-brand-ink p-4 text-primary-foreground shadow-soft">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-primary-foreground/70">
                        Order #{detailOrder.id.slice(0, 8)}
                      </p>
                      <p className="mt-1 text-lg font-extrabold leading-tight">
                        {statusLabels[detailOrder.status] || detailOrder.status}
                      </p>
                      <p className="mt-0.5 text-xs text-primary-foreground/75">
                        From {detailOrder.transport_mode_name || "local market"} · Placed {new Date(detailOrder.created_at).toLocaleDateString()}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-background/95 px-3 py-1 text-[11px] font-bold text-primary">
                      {statusLabels[detailOrder.status] || detailOrder.status}
                    </span>
                  </div>
                  <div className="mt-4 flex items-start">
                    {trackingStages.map((stage, index) => {
                      const done = stage.done(detailOrder.status);
                      const nextDone = index < trackingStages.length - 1 ? trackingStages[index + 1].done(detailOrder.status) : false;
                      const StageIcon = stage.icon;
                      return (
                        <div key={stage.label} className="flex flex-1 flex-col items-center gap-1.5 text-center">
                          <div className="flex w-full items-center">
                            <span className={`h-0.5 flex-1 rounded ${index === 0 ? "bg-transparent" : done ? "bg-background/60" : "bg-background/20"}`} aria-hidden="true" />
                            <span className={`flex h-8 w-8 items-center justify-center rounded-full border ${done ? "border-background bg-background text-primary" : "border-primary-foreground/25 bg-primary-foreground/10 text-primary-foreground/60"}`}>
                              <StageIcon className="h-4 w-4" aria-hidden="true" />
                            </span>
                            <span className={`h-0.5 flex-1 rounded ${index === trackingStages.length - 1 ? "bg-transparent" : done && nextDone ? "bg-background/60" : "bg-background/20"}`} aria-hidden="true" />
                          </div>
                          <span className={`text-[9.5px] font-semibold leading-tight ${done ? "text-primary-foreground" : "text-primary-foreground/60"}`}>
                            {stage.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="grid min-w-0 grid-cols-1 gap-3 rounded-2xl border border-border/70 bg-muted/30 p-3 text-sm sm:grid-cols-2 sm:p-4">
                  <div><span className="text-muted-foreground">Total:</span> <span className="ml-1 font-bold text-foreground">{detailOrder.total?.toLocaleString()} RWF</span></div>
                  <div><span className="text-muted-foreground">Status:</span> <span className={`ml-1 rounded-full px-2 py-0.5 text-xs font-semibold ${statusColors[detailOrder.status]}`}>{statusLabels[detailOrder.status]}</span></div>
                  <div><span className="text-muted-foreground">Transport:</span> <span className="ml-1 text-foreground">{(detailOrder.transport_fee || 0).toLocaleString()} RWF</span></div>
                  <div><span className="text-muted-foreground">Main Transport Model:</span> <span className="ml-1 text-foreground">{detailOrder.transport_mode_name || "Not recorded"}</span></div>
                  {detailOrder.delivery_fee_status === "pending_negotiation" ? <p className="col-span-2 rounded-xl bg-accent p-2.5 text-xs text-accent-foreground">Delivery fee to be agreed on delivery. The displayed total is provisional and excludes that fee.</p> : detailOrder.delivery_fee_agreed_amount != null ? <div className="col-span-2"><span className="text-muted-foreground">Agreed delivery fee:</span> <span className="ml-1 text-foreground">{Number(detailOrder.delivery_fee_agreed_amount).toLocaleString()} RWF</span></div> : null}
                </div>
                <DeliveryDetails
                  address={detailOrder.delivery_address}
                  order={detailOrder as any}
                  description={(detailOrder as any).delivery_description}
                  distanceKm={detailOrder.delivery_distance_km}
                  defaultExpanded
                />

                <OrderRefundSummary refundInfo={detailRefunds} />

                <h4 className="font-bold text-foreground">Products by Seller</h4>
                <div className="max-h-[260px] space-y-3 overflow-y-auto pr-1">
                  {Object.entries(grouped).map(([sellerId, group]) => (
                    <div key={sellerId} className="rounded-2xl border border-border/70 bg-card p-3">
                      <div className="mb-2 flex flex-wrap items-center gap-2">
                        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-accent text-primary"><Store className="h-3.5 w-3.5" /></span>
                        <span className="text-sm font-semibold text-foreground">{group.sellerName}</span>
                        {group.sellerPhone && (
                          <span className="flex items-center gap-1 text-xs text-muted-foreground">
                            <Phone className="h-3 w-3" /> {group.sellerPhone}
                          </span>
                        )}
                      </div>
                      {group.items.map((item: any, i: number) => {
                        const itemForLookup = { ...item, seller_id: item.seller_id || sellerId };
                        const refunded = detailRefunds.isRefundedItem(itemForLookup);
                        const refundAmt = detailRefunds.getRefundAmount(itemForLookup);
                        return (
                          <div
                            key={i}
                            className={`mb-1.5 flex justify-between gap-2 rounded-xl border p-2.5 ${
                              refunded ? "border-destructive/40 bg-destructive/5" : "border-border/60"
                            }`}
                          >
                            <div className="flex min-w-0 gap-2">
                              {getDetailImage(item) ? (
                                <img src={getDetailImage(item)!} alt={item.product_name} loading="lazy" className="h-12 w-12 shrink-0 rounded-lg object-cover" />
                              ) : null}
                              <div className="min-w-0">
                              <p className={`text-sm font-semibold ${refunded ? "text-destructive line-through" : "text-foreground"}`}>
                                {item.product_name}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {item.quantity} × {item.unit_price?.toLocaleString()} RWF
                              </p>
                              <p className="text-xs text-muted-foreground">Transport model: {getOrderItemTransportModelName(detailOrder, item.variation_id) || "Not recorded"}</p>
                              <CartNoteDisplay note={item.note} />
                              </div>
                              {refunded && (
                                <span className="mt-1 inline-block rounded-full bg-destructive/10 px-2 py-0.5 text-[10px] font-semibold text-destructive">
                                  Refunded -{refundAmt.toLocaleString()} RWF
                                </span>
                              )}
                            </div>
                            <span className={`text-sm font-semibold ${refunded ? "text-muted-foreground line-through" : "text-foreground"}`}>
                              {((item.quantity || 1) * (item.unit_price || 0)).toLocaleString()} RWF
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
                <div>
                  <h4 className="mb-3 font-bold text-foreground">Order tracking</h4>
                  <OrderActivityTimeline orderId={detailOrder.id} />
                </div>
              </div>
            );
          })()}
          <DialogFooter>
            <Button variant="outline" className="rounded-xl" onClick={() => setDetailOrder(null)}>Close</Button>
            {detailOrder?.status === "delivered" && (
              <Button className="rounded-xl" disabled={actionLoading[detailOrder.id] === "confirm"} onClick={() => handleConfirmReceipt(detailOrder)}>
                {actionLoading[detailOrder.id] === "confirm" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle className="h-4 w-4" />
                )}
                Confirm Received
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default MyOrders;
