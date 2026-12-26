import { useState, useEffect } from "react";
import CartNoteDisplay from "@/components/orders/CartNoteDisplay";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { ClipboardList, Package, CheckCircle, DollarSign, Eye, ChevronLeft, ChevronRight, ArrowRight, Truck, MapPin, XCircle, Check, Phone, Mail, CalendarIcon, FileSpreadsheet, FileText, X, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { motion } from "framer-motion";
import EarningsChart from "@/components/dashboard/EarningsChart";
import { notifyEvent, shortOrderId } from "@/lib/notify";
import { formatDateTime } from "@/lib/formatters";
import { getAdjustedOrderFinancials } from "@/lib/order-financials";
import { normalizeRefundItems, createRefundLookup } from "@/lib/refund-utils";
import { exportToExcel, exportToPDF, formatDateTimeForExport, type ExportColumn } from "@/lib/report-export";
import DeliveryDetails from "@/components/orders/DeliveryDetails";
import SupportBriefCard from "@/components/orders/SupportBriefCard";

const statusLabels: Record<string, string> = {
  assigned_to_agent: "Assigned", shopping: "Shopping", packed: "Packed",
  in_delivery: "In Delivery", delivered: "Delivered", buyer_confirmed: "Confirmed", cancelled: "Cancelled",
};
const statusColors: Record<string, string> = {
  assigned_to_agent: "bg-blue-100 text-blue-800",
  shopping: "bg-primary/10 text-primary",
  packed: "bg-accent/10 text-accent-foreground",
  in_delivery: "bg-purple-100 text-purple-800",
  delivered: "bg-primary/20 text-primary",
  buyer_confirmed: "bg-primary/30 text-primary",
  cancelled: "bg-destructive/10 text-destructive",
};

const agentNextStatus: Record<string, string> = {
  assigned_to_agent: "shopping",
  shopping: "packed",
};

interface SellerProfile {
  full_name: string;
  phone: string;
  email: string;
}

const AgentDashboard = () => {
  const { user } = useAuth();
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [detailOrder, setDetailOrder] = useState<any>(null);
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 10;
  const [stats, setStats] = useState({ assigned: 0, completed: 0, todayMoney: 0, todayCommission: 0, totalHandled: 0, totalRefunds: 0 });

  // Filters for orders table
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [driverFilter, setDriverFilter] = useState<string>("all");
  const [orderSearch, setOrderSearch] = useState("");
  const [dateFrom, setDateFrom] = useState<Date | undefined>();
  const [dateTo, setDateTo] = useState<Date | undefined>();

  // Maps for resolving names in table rows
  const [driverMap, setDriverMap] = useState<Record<string, { name: string; phone: string; vehicle_plate: string }>>({});
  const [buyerMap, setBuyerMap] = useState<Record<string, { full_name: string; phone: string }>>({});
  const [refundsByOrder, setRefundsByOrder] = useState<Record<string, number>>({});

  // Driver assignment
  const [driverDialog, setDriverDialog] = useState<any>(null);
  const [driverForm, setDriverForm] = useState({ name: "", phone: "", email: "", plate: "", driver_id: "" });
  const [existingDrivers, setExistingDrivers] = useState<any[]>([]);
  const [useExisting, setUseExisting] = useState(false);

  // Item picking
  const [pickingOrder, setPickingOrder] = useState<any>(null);
  const [itemStatuses, setItemStatuses] = useState<any[]>([]);
  const [itemSubmitting, setItemSubmitting] = useState<Record<string, "picked" | "not_available" | null>>({});
  const [finishSubmitting, setFinishSubmitting] = useState(false);
  // Seller profiles for picking and detail
  const [pickingSellers, setPickingSellers] = useState<Record<string, SellerProfile>>({});
  const [pickingProductSellerMap, setPickingProductSellerMap] = useState<Record<string, string>>({});
  const [pickingSellersLoading, setPickingSellersLoading] = useState(false);

  const fetchOrders = async () => {
    if (!user) return;
    setLoading(true);
    const [{ data }, { data: driversData }] = await Promise.all([
      supabase.from("orders").select("*").eq("assigned_agent_id", user.id).order("created_at", { ascending: false }),
      supabase.from("drivers").select("*"),
    ]);
    const enriched = (data || []).map((o: any) => ({ ...o, cart_snapshot: Array.isArray(o.cart_snapshot) ? o.cart_snapshot : [] }));
    setOrders(enriched);
    setExistingDrivers(driversData || []);

    // Build driver lookup
    const dMap: Record<string, { name: string; phone: string; vehicle_plate: string }> = {};
    (driversData || []).forEach((d: any) => { dMap[d.id] = { name: d.name, phone: d.phone, vehicle_plate: d.vehicle_plate }; });
    setDriverMap(dMap);

    // Buyer profiles for all orders
    const buyerIds = [...new Set(enriched.map((o: any) => o.user_id).filter(Boolean))];
    if (buyerIds.length > 0) {
      const { data: profiles } = await supabase.from("profiles").select("user_id, full_name, phone").in("user_id", buyerIds);
      const bMap: Record<string, { full_name: string; phone: string }> = {};
      (profiles || []).forEach((p: any) => { bMap[p.user_id] = { full_name: p.full_name || "Buyer", phone: p.phone || "" }; });
      setBuyerMap(bMap);
    }

    // Refund totals per order
    const orderIds = enriched.map((o: any) => o.id);
    if (orderIds.length > 0) {
      const { data: refunds } = await supabase.from("refunds").select("order_id, total_refund_amount").in("order_id", orderIds);
      const rMap: Record<string, number> = {};
      (refunds || []).forEach((r: any) => { rMap[r.order_id] = (rMap[r.order_id] || 0) + (r.total_refund_amount || 0); });
      setRefundsByOrder(rMap);
    }

    const today = new Date().toISOString().split("T")[0];
    const todayDelivered = enriched.filter(o => o.status === "delivered" && o.updated_at?.startsWith(today));
    const completedAll = enriched.filter(o => ["delivered", "buyer_confirmed"].includes(o.status));
    const totalRefunds = enriched.reduce((s: number, o: any) => s + (o.refund_amount || 0), 0);
    setStats({
      assigned: enriched.filter(o => ["assigned_to_agent", "shopping", "packed"].includes(o.status)).length,
      completed: completedAll.length,
      todayMoney: todayDelivered.reduce((s: number, o: any) => s + (o.total || 0), 0),
      todayCommission: todayDelivered.reduce((s: number, o: any) => s + (o.agent_commission || 0), 0),
      totalHandled: enriched.length,
      totalRefunds,
    });
    setLoading(false);
  };

  useEffect(() => { fetchOrders(); }, [user]);

  /** Resolve seller profiles + product->seller map from snapshot, statuses and listings */
  const resolveSellers = async (order: any): Promise<{ profiles: Record<string, SellerProfile>; productSellerMap: Record<string, string> }> => {
    const cartItems = Array.isArray(order.cart_snapshot) ? order.cart_snapshot : [];
    const snapItems = Array.isArray(order.commission_snapshot?.items) ? order.commission_snapshot.items : [];

    const sellerIds = new Set<string>();
    const productSellerMap: Record<string, string> = {};
    cartItems.forEach((ci: any) => { if (ci.seller_id) { sellerIds.add(ci.seller_id); if (ci.product_id) productSellerMap[ci.product_id] = ci.seller_id; } });
    snapItems.forEach((si: any) => { if (si.seller_id) { sellerIds.add(si.seller_id); if (si.product_id) productSellerMap[si.product_id] = si.seller_id; } });

    const { data: ois } = await supabase.from("order_item_statuses").select("seller_id").eq("order_id", order.id);
    (ois || []).forEach((o: any) => { if (o.seller_id) sellerIds.add(o.seller_id); });

    // Always supplement via product_market_listings — fills gaps when snapshots lack seller_id
    const productIds = [...new Set(cartItems.map((ci: any) => ci.product_id).filter(Boolean))] as string[];
    if (productIds.length > 0 && order.market_id) {
      const { data: listings } = await supabase
        .from("product_market_listings")
        .select("seller_id, product_id")
        .in("product_id", productIds)
        .eq("market_id", order.market_id);
      (listings || []).forEach((l: any) => {
        if (l.seller_id) {
          sellerIds.add(l.seller_id);
          if (l.product_id && !productSellerMap[l.product_id]) productSellerMap[l.product_id] = l.seller_id;
        }
      });
    }

    if (sellerIds.size === 0) return { profiles: {}, productSellerMap };

    const { data: profiles } = await supabase.from("profiles").select("user_id, full_name, phone, email").in("user_id", [...sellerIds]);
    const map: Record<string, SellerProfile> = {};
    (profiles || []).forEach((p: any) => {
      const fallbackName = (p.email ? String(p.email).split("@")[0] : "") || p.phone || "";
      map[p.user_id] = { full_name: (p.full_name && p.full_name.trim()) || fallbackName || "Unnamed seller", phone: p.phone || "", email: p.email || "" };
    });
    return { profiles: map, productSellerMap };
  };

  const handleStartShopping = async (order: any) => {
    // Check if items already exist (prevent duplicates)
    const { data: existing } = await supabase.from("order_item_statuses").select("id").eq("order_id", order.id).limit(1);
    if (existing && existing.length > 0) {
      // Items already exist, just update status
      const { error } = await supabase.from("orders").update({ status: "shopping" }).eq("id", order.id);
      if (error) { toast.error("Failed to update"); return; }
    } else {
      const { error } = await supabase.from("orders").update({ status: "shopping" }).eq("id", order.id);
      if (error) { toast.error("Failed to update"); return; }

      // Resolve sellers for seller_id
      const { productSellerMap } = await resolveSellers(order);
      const items = order.cart_snapshot.map((item: any, idx: number) => {
        const snapItems = Array.isArray(order.commission_snapshot?.items) ? order.commission_snapshot.items : [];
        const snapItem = snapItems[idx] || {};
        const sellerId = item.seller_id || snapItem.seller_id || (item.product_id ? productSellerMap[item.product_id] : null) || null;
        return {
          order_id: order.id,
          product_id: item.product_id || null,
          product_name: item.product_name,
          variation_id: item.variation_id || "",
          quantity: item.quantity || 1,
          unit_price: item.unit_price || 0,
          unit: item.unit || "",
          status: "pending",
          seller_id: sellerId,
        };
      });
      if (items.length > 0) {
        await supabase.from("order_item_statuses").insert(items);
      }
    }

    await notifyEvent({
      event_key: "order.shopping_started",
      user_ids: [order.user_id],
      variables: { order_short: shortOrderId(order.id) },
      dedup_key: `shopping-started-${order.id}`,
    });
    toast.success("Started shopping");
    fetchOrders();
  };

  const handleOpenPicking = async (order: any) => {
    // Reset & open dialog FIRST so user sees loading, then resolve sellers BEFORE items render
    setPickingSellers({});
    setPickingProductSellerMap({});
    setItemStatuses([]);
    setPickingSellersLoading(true);
    setPickingOrder(order);

    // Resolve sellers FIRST (so dialog shows real names, not "Loading…")
    const { profiles: sellers, productSellerMap } = await resolveSellers(order);
    setPickingSellers(sellers);
    setPickingProductSellerMap(productSellerMap);
    setPickingSellersLoading(false);

    const { data } = await supabase.from("order_item_statuses").select("*").eq("order_id", order.id);

    if (!data || data.length === 0) {
      // Create items if not exists (backward compat) — with seller_id
      const items = order.cart_snapshot.map((item: any, idx: number) => {
        const snapItems = Array.isArray(order.commission_snapshot?.items) ? order.commission_snapshot.items : [];
        const snapItem = snapItems[idx] || {};
        const sellerId = item.seller_id || snapItem.seller_id || (item.product_id ? productSellerMap[item.product_id] : null) || null;
        return {
          order_id: order.id,
          product_id: item.product_id || null,
          product_name: item.product_name,
          variation_id: item.variation_id || "",
          quantity: item.quantity || 1,
          unit_price: item.unit_price || 0,
          unit: item.unit || "",
          status: "pending",
          seller_id: sellerId,
        };
      });
      if (items.length > 0) {
        const { data: created } = await supabase.from("order_item_statuses").insert(items).select();
        setItemStatuses(created || []);
      }
    } else {
      // Deduplicate: group by variation_id+product_name, keep only one per unique combo
      const seen = new Map<string, any>();
      const duplicateIds: string[] = [];
      data.forEach(item => {
        const key = `${item.variation_id}|${item.product_name}|${item.seller_id || ""}`;
        if (!seen.has(key)) {
          seen.set(key, item);
        } else {
          duplicateIds.push(item.id);
        }
      });
      // Clean up duplicates from DB
      if (duplicateIds.length > 0) {
        await supabase.from("order_item_statuses").delete().in("id", duplicateIds);
      }
      // Backfill missing seller_id from cart_snapshot / commission_snapshot / productSellerMap
      const cartItems = Array.isArray(order.cart_snapshot) ? order.cart_snapshot : [];
      const snapItems = Array.isArray(order.commission_snapshot?.items) ? order.commission_snapshot.items : [];
      const backfills: Array<{ id: string; seller_id: string }> = [];
      const resolved = [...seen.values()].map((it: any) => {
        if (it.seller_id) return it;
        const ci = cartItems.find((c: any) => c.variation_id === it.variation_id) || cartItems.find((c: any) => c.product_name === it.product_name);
        const si = snapItems.find((s: any) => s.variation_id === it.variation_id) || snapItems.find((s: any) => s.product_name === it.product_name);
        const sid = ci?.seller_id || si?.seller_id || (ci?.product_id ? productSellerMap[ci.product_id] : null);
        if (sid) {
          backfills.push({ id: it.id, seller_id: sid });
          return { ...it, seller_id: sid };
        }
        return it;
      });
      // Persist backfills async (best-effort) so future opens are instant
      backfills.forEach(b => {
        supabase.from("order_item_statuses").update({ seller_id: b.seller_id }).eq("id", b.id).then(() => {});
      });
      setItemStatuses(resolved);
    }
  };

  const handleItemStatus = async (itemId: string, status: "picked" | "not_available") => {
    if (itemSubmitting[itemId]) return; // prevent double-click
    setItemSubmitting(prev => ({ ...prev, [itemId]: status }));
    try {
      const item = itemStatuses.find(i => i.id === itemId);
      const snapItems = pickingOrder?.commission_snapshot?.items || [];
      const snapItem =
        snapItems.find((si: any) => si.variation_id === item?.variation_id && (si.seller_id || "") === (item?.seller_id || "")) ||
        snapItems.find((si: any) => si.variation_id === item?.variation_id) ||
        snapItems.find((si: any) => si.product_name === item?.product_name && (si.seller_id || "") === (item?.seller_id || ""));
      const buyerPrice = snapItem?.buyer_price || item?.unit_price || 0;
      const refund = status === "not_available" ? buyerPrice * (item?.quantity || 1) : 0;

      await supabase.from("order_item_statuses").update({
        status, refund_amount: refund,
      } as any).eq("id", itemId);

      setItemStatuses(prev => prev.map(i => i.id === itemId ? { ...i, status, refund_amount: refund } : i));

      if (pickingOrder?.user_id) {
        await notifyEvent({
          event_key: status === "picked" ? "order.item_found" : "order.item_unavailable",
          user_ids: [pickingOrder.user_id],
          variables: {
            order_short: shortOrderId(pickingOrder.id),
            product_name: item?.product_name || "Item",
            amount: refund.toLocaleString(),
          },
          dedup_key: `item-${status}-${itemId}`,
        });
      }
    } finally {
      setItemSubmitting(prev => ({ ...prev, [itemId]: null }));
    }
  };

  // Seller resolution for order detail
  const [detailSellers, setDetailSellers] = useState<Record<string, SellerProfile>>({});
  const [detailItemStatuses, setDetailItemStatuses] = useState<any[]>([]);
  const [detailRefunds, setDetailRefunds] = useState<any[]>([]);
  const [detailBuyer, setDetailBuyer] = useState<SellerProfile | null>(null);
  const [detailDriver, setDetailDriver] = useState<{ name: string; phone: string; vehicle_plate?: string } | null>(null);
  const [detailListingMap, setDetailListingMap] = useState<Record<string, string>>({});

  const fetchSellersForOrder = async (order: any) => {
    setDetailBuyer(null);
    setDetailDriver(null);
    setDetailListingMap({});

    const { profiles: sellers } = await resolveSellers(order);

    // Build a product_id -> seller_id map from product_market_listings as a fallback
    const cartItems = Array.isArray(order.cart_snapshot) ? order.cart_snapshot : [];
    const productIds = [...new Set(cartItems.map((ci: any) => ci.product_id).filter(Boolean))] as string[];
    const listingMap: Record<string, string> = {};
    if (productIds.length > 0 && order.market_id) {
      const { data: listings } = await supabase
        .from("product_market_listings")
        .select("product_id, seller_id")
        .in("product_id", productIds)
        .eq("market_id", order.market_id);
      (listings || []).forEach((l: any) => { listingMap[l.product_id] = l.seller_id; });

      // Ensure profiles for these sellers are loaded too
      const extraIds = [...new Set(Object.values(listingMap))].filter((sid) => sid && !sellers[sid]);
      if (extraIds.length > 0) {
        const { data: extraProfiles } = await supabase
          .from("profiles")
          .select("user_id, full_name, phone, email")
          .in("user_id", extraIds);
        (extraProfiles || []).forEach((p: any) => {
          const fallbackName = (p.email ? String(p.email).split("@")[0] : "") || p.phone || "";
          sellers[p.user_id] = { full_name: (p.full_name && p.full_name.trim()) || fallbackName || "Unnamed seller", phone: p.phone || "", email: p.email || "" };
        });
      }
    }
    setDetailListingMap(listingMap);
    setDetailSellers(sellers);

    const [{ data: ois }, { data: refunds }, { data: buyerProfile }, driverRes] = await Promise.all([
      supabase.from("order_item_statuses").select("*").eq("order_id", order.id),
      supabase.from("refunds").select("*, refund_items(*)").eq("order_id", order.id),
      supabase.from("profiles").select("full_name, phone, email").eq("user_id", order.user_id).maybeSingle(),
      order.driver_id
        ? supabase.from("drivers").select("name, phone, vehicle_plate").eq("id", order.driver_id).maybeSingle()
        : Promise.resolve({ data: null } as any),
    ]);
    setDetailItemStatuses(ois || []);
    setDetailRefunds(refunds || []);
    if (buyerProfile) {
      setDetailBuyer({
        full_name: buyerProfile.full_name || "Buyer",
        phone: buyerProfile.phone || "",
        email: buyerProfile.email || "",
      });
    }
    if (driverRes?.data) {
      setDetailDriver({
        name: driverRes.data.name,
        phone: driverRes.data.phone,
        vehicle_plate: driverRes.data.vehicle_plate,
      });
    }
  };

  const handleFinishPicking = async () => {
    if (!pickingOrder || !user) return;
    if (finishSubmitting) return;
    setFinishSubmitting(true);
    try {
    // Use buyer price for refund calculation
    const snapItems = pickingOrder?.commission_snapshot?.items || [];
    const totalRefund = itemStatuses
      .filter(i => i.status === "not_available")
      .reduce((s, i) => {
        const snapItem =
          snapItems.find((si: any) => si.variation_id === i.variation_id && (si.seller_id || "") === (i.seller_id || "")) ||
          snapItems.find((si: any) => si.variation_id === i.variation_id) ||
          snapItems.find((si: any) => si.product_name === i.product_name && (si.seller_id || "") === (i.seller_id || ""));
        const buyerPrice = snapItem?.buyer_price || i.unit_price || 0;
        return s + buyerPrice * (i.quantity || 1);
      }, 0);

    await supabase.from("orders").update({
      status: "packed",
      refund_amount: totalRefund,
    } as any).eq("id", pickingOrder.id);

    const unavailableItems = itemStatuses.filter(i => i.status === "not_available");

    if (unavailableItems.length > 0 && totalRefund > 0) {
      const { data: existingRefunds } = await supabase.from("refunds").select("id").eq("order_id", pickingOrder.id).limit(1);
      let refundId: string;

      if (existingRefunds && existingRefunds.length > 0) {
        refundId = existingRefunds[0].id;
        await supabase.from("refunds").update({ total_refund_amount: totalRefund }).eq("id", refundId);
      } else {
        const { data: newRefund } = await supabase.from("refunds").insert({
          order_id: pickingOrder.id,
          buyer_id: pickingOrder.user_id,
          total_refund_amount: totalRefund,
          status: "pending",
          created_by: user.id,
        }).select("id").single();
        refundId = newRefund?.id || "";
      }

      if (refundId) {
        const refundItemsData = unavailableItems.map((item: any) => {
          const snapItem =
            snapItems.find((si: any) => si.variation_id === item.variation_id && (si.seller_id || "") === (item.seller_id || "")) ||
            snapItems.find((si: any) => si.variation_id === item.variation_id) ||
            snapItems.find((si: any) => si.product_name === item.product_name && (si.seller_id || "") === (item.seller_id || ""));
          const buyerPrice = snapItem?.buyer_price || item.unit_price || 0;
          return {
            refund_id: refundId,
            order_item_status_id: item.id,
            product_name: item.product_name,
            seller_id: item.seller_id || null,
            quantity: item.quantity || 1,
            unit_price: item.unit_price || 0,
            refund_amount: buyerPrice * (item.quantity || 1),
            reason: "Item not available during shopping",
          };
        });

        const { data: existingRefundItems } = await supabase
          .from("refund_items")
          .select("id, order_item_status_id")
          .eq("refund_id", refundId);

        const existingByStatusId = new Map((existingRefundItems || []).map((item: any) => [item.order_item_status_id, item]));
        const updates = refundItemsData.filter((item: any) => existingByStatusId.has(item.order_item_status_id));
        const inserts = refundItemsData.filter((item: any) => !existingByStatusId.has(item.order_item_status_id));

        await Promise.all([
          ...updates.map((item: any) => supabase.from("refund_items").update(item).eq("id", existingByStatusId.get(item.order_item_status_id)?.id)),
          inserts.length > 0 ? supabase.from("refund_items").insert(inserts) : Promise.resolve(),
        ]);

        const { data: allRefunds } = await supabase.from("refunds").select("*, refund_items(*)").eq("order_id", pickingOrder.id);
        const normalizedRefundItems = normalizeRefundItems((allRefunds || []).flatMap((refund: any) => refund.refund_items || []));
        const adjusted = getAdjustedOrderFinancials(pickingOrder, normalizedRefundItems);

        await supabase.from("orders").update({
          refund_amount: adjusted.refundTotal,
          platform_fee: adjusted.platformFee,
          agent_commission: adjusted.agentCommission,
          commission_snapshot: {
            ...(pickingOrder.commission_snapshot || {}),
            total_commission: adjusted.totalCommission,
            agent_commission: adjusted.agentCommission,
            platform_fee: adjusted.platformFee,
            seller_receives: adjusted.sellerNet,
            buyer_pays: adjusted.buyerPayableTotal,
            refund_total: adjusted.refundTotal,
          },
        } as any).eq("id", pickingOrder.id);

        await supabase.from("refund_logs").insert({
          refund_id: refundId,
          action: "created",
          performed_by: user.id,
          new_status: "pending",
          note: `Refund created: ${unavailableItems.length} item(s) unavailable, total ${totalRefund.toLocaleString()} RWF`,
        });
      }

      await supabase.functions.invoke("notify-event", {
        body: {
          event_key: "refund.created",
          user_ids: [pickingOrder.user_id],
          variables: { order_short: pickingOrder.id.slice(0, 8).toUpperCase(), amount: totalRefund.toLocaleString() },
          dedup_key: `refund-created-${pickingOrder.id}`,
        },
      });
    }

    await notifyEvent({
      event_key: "order.packed",
      user_ids: [pickingOrder.user_id],
      variables: { order_short: shortOrderId(pickingOrder.id) },
      dedup_key: `order-packed-${pickingOrder.id}`,
    });

    toast.success("Order packed!");
    setPickingOrder(null);
    fetchOrders();
    } finally {
      setFinishSubmitting(false);
    }
  };

  const handleAssignDriver = async () => {
    if (!driverDialog || !user) return;
    let driverId = "";

    if (useExisting && driverForm.driver_id) {
      driverId = driverForm.driver_id;
    } else if (!useExisting) {
      if (!driverForm.name.trim() || !driverForm.phone.trim() || !driverForm.plate.trim()) {
        toast.error("Please fill all driver details"); return;
      }

      const { data, error: fnError } = await supabase.functions.invoke("register-driver", {
        body: {
          name: driverForm.name.trim(),
          phone: driverForm.phone.trim(),
          plate: driverForm.plate.trim(),
          agent_id: user.id,
        },
      });

      if (fnError || data?.error) {
        toast.error(data?.error || fnError?.message || "Failed to register driver");
        return;
      }

      driverId = data.driver_id;
      toast.success(`Driver registered! Login: phone ${data.login_phone}, password: ${data.login_password}`, { duration: 10000 });
    } else {
      toast.error("Please select or register a driver"); return;
    }

    const { error } = await supabase.from("orders").update({
      driver_id: driverId, status: "in_delivery"
    }).eq("id", driverDialog.id);
    if (error) { toast.error("Failed to assign driver"); return; }

    // Notify buyer of driver assignment
    await notifyEvent({
      event_key: "order.picked_up",
      user_ids: [driverDialog.user_id],
      variables: {
        order_short: shortOrderId(driverDialog.id),
        driver_name: driverForm.name || "Your driver",
      },
      dedup_key: `driver-pickedup-${driverDialog.id}`,
    });

    // Notify the assigned driver (if linked to a user account)
    const { data: drv } = await supabase.from("drivers").select("user_id").eq("id", driverId).maybeSingle();
    if (drv?.user_id) {
      await notifyEvent({
        event_key: "driver.assignment",
        user_ids: [drv.user_id],
        variables: {
          order_short: shortOrderId(driverDialog.id),
          market_name: "the market",
          address: driverDialog.delivery_address || "delivery address",
        },
        dedup_key: `driver-assign-${driverDialog.id}`,
      });
    }

    toast.success("Driver assigned, order is in delivery");
    setDriverDialog(null);
    setDriverForm({ name: "", phone: "", email: "", plate: "", driver_id: "" });
    fetchOrders();
  };

  const activeOrders = orders.filter(o => ["assigned_to_agent", "shopping", "packed"].includes(o.status));
  const completedOrders = orders.filter(o => ["delivered", "in_delivery", "buyer_confirmed", "cancelled"].includes(o.status));
  const allOrders = [...activeOrders, ...completedOrders];

  // Apply filters
  const filteredOrders = allOrders.filter(o => {
    if (statusFilter !== "all" && o.status !== statusFilter) return false;
    if (driverFilter !== "all") {
      if (driverFilter === "none" && o.driver_id) return false;
      if (driverFilter !== "none" && o.driver_id !== driverFilter) return false;
    }
    if (orderSearch) {
      const q = orderSearch.toLowerCase();
      const buyer = buyerMap[o.user_id]?.full_name?.toLowerCase() || "";
      const driver = o.driver_id ? (driverMap[o.driver_id]?.name?.toLowerCase() || "") : "";
      if (!o.id.toLowerCase().includes(q) && !buyer.includes(q) && !driver.includes(q)) return false;
    }
    const refDate = new Date(o.created_at);
    if (dateFrom && refDate < dateFrom) return false;
    if (dateTo) {
      const end = new Date(dateTo); end.setHours(23, 59, 59, 999);
      if (refDate > end) return false;
    }
    return true;
  });

  const filteredTotals = filteredOrders.reduce((acc, o) => ({
    total: acc.total + (o.total || 0),
    commission: acc.commission + (o.agent_commission || 0),
    refunds: acc.refunds + (refundsByOrder[o.id] || o.refund_amount || 0),
  }), { total: 0, commission: 0, refunds: 0 });

  const todayStr = new Date().toISOString().split("T")[0];
  const dailyTotals = filteredOrders.reduce((acc, o) => {
    const day = (o.updated_at || o.created_at || "").startsWith(todayStr);
    if (!day) return acc;
    return {
      total: acc.total + (o.total || 0),
      refunds: acc.refunds + (refundsByOrder[o.id] || o.refund_amount || 0),
      count: acc.count + 1,
    };
  }, { total: 0, refunds: 0, count: 0 });

  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / PAGE_SIZE));
  const paginated = filteredOrders.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const statCards = [
    { label: "Active Orders", value: stats.assigned, icon: ClipboardList },
    { label: "Total Handled", value: stats.totalHandled, icon: Package },
    { label: "Completed", value: stats.completed, icon: CheckCircle },
    { label: "Today's Money Handled", value: `${stats.todayMoney.toLocaleString()} RWF`, icon: DollarSign },
    { label: "Today's Earning", value: `${stats.todayCommission.toLocaleString()} RWF`, icon: DollarSign },
  ];

  const exportColumns: ExportColumn<any>[] = [
    { header: "Date", accessor: (r) => formatDateTimeForExport(r.created_at), width: 18 },
    { header: "Order ID", accessor: (r) => r.id, width: 38 },
    { header: "Buyer", accessor: (r) => buyerMap[r.user_id]?.full_name || "—", width: 22 },
    { header: "Buyer Phone", accessor: (r) => buyerMap[r.user_id]?.phone || "", width: 16 },
    { header: "Driver", accessor: (r) => (r.driver_id ? driverMap[r.driver_id]?.name || "—" : "—"), width: 22 },
    { header: "Driver Phone", accessor: (r) => (r.driver_id ? driverMap[r.driver_id]?.phone || "" : ""), width: 16 },
    { header: "Total (RWF)", accessor: (r) => r.total ?? 0, width: 14 },
    { header: "Earning (RWF)", accessor: (r) => r.agent_commission ?? 0, width: 14 },
    { header: "Refund (RWF)", accessor: (r) => refundsByOrder[r.id] || r.refund_amount || 0, width: 14 },
    { header: "Status", accessor: (r) => statusLabels[r.status] || r.status, width: 14 },
  ];

  const handleExport = (kind: "excel" | "pdf") => {
    const filename = `agent-orders-${new Date().toISOString().slice(0, 10)}`;
    const subtitle = `${filteredOrders.length} orders | Total: ${filteredTotals.total.toLocaleString()} RWF | Earnings: ${filteredTotals.commission.toLocaleString()} RWF`;
    if (kind === "excel") {
      exportToExcel(filteredOrders, exportColumns, filename, "Agent Orders");
    } else {
      exportToPDF(filteredOrders, exportColumns, filename, {
        title: "Agent Orders Report",
        subtitle,
        orientation: "landscape",
      });
    }
  };

  const clearFilters = () => {
    setOrderSearch(""); setStatusFilter("all"); setDriverFilter("all");
    setDateFrom(undefined); setDateTo(undefined); setPage(1);
  };

  /** Helper: get seller info for a cart item using seller_id directly */
  const getSellerForItem = (item: any, sellers: Record<string, SellerProfile>, order?: any) => {
    // 1. Direct seller_id from cart_snapshot
    if (item.seller_id && sellers[item.seller_id]) return { seller: sellers[item.seller_id], sellerId: item.seller_id };
    // 2. From commission_snapshot items (matched by index or variation_id)
    const snapItems = Array.isArray(order?.commission_snapshot?.items) ? order.commission_snapshot.items : [];
    const snapItem = snapItems.find((si: any) => si.variation_id === item.variation_id) || {};
    if (snapItem.seller_id && sellers[snapItem.seller_id]) return { seller: sellers[snapItem.seller_id], sellerId: snapItem.seller_id };
    return { seller: null, sellerId: item.seller_id || "unknown" };
  };

  /** Group cart items by seller for display */
  const groupBySeller = (cartItems: any[], sellers: Record<string, SellerProfile>, order?: any) => {
    const groups: Record<string, { seller: SellerProfile | null; sellerId: string; items: any[] }> = {};
    cartItems.forEach(item => {
      const { seller, sellerId } = getSellerForItem(item, sellers, order);
      if (!groups[sellerId]) groups[sellerId] = { seller, sellerId, items: [] };
      groups[sellerId].items.push(item);
    });
    return Object.values(groups);
  };

  /** Group item statuses by seller for picking dialog */
  const groupItemStatusesBySeller = (
    items: any[],
    sellers: Record<string, SellerProfile>,
    order: any,
    productSellerMap: Record<string, string> = {}
  ) => {
    const cartItems = Array.isArray(order?.cart_snapshot) ? order.cart_snapshot : [];
    const snapItems = Array.isArray(order?.commission_snapshot?.items) ? order.commission_snapshot.items : [];
    const groups: Record<string, { seller: SellerProfile | null; items: any[] }> = {};
    items.forEach(item => {
      let seller: SellerProfile | null = null;
      let sellerId = item.seller_id || "unknown";
      if (item.seller_id && sellers[item.seller_id]) {
        seller = sellers[item.seller_id];
      } else {
        // Try matching by variation_id, then by product_name
        const cartItem =
          cartItems.find((ci: any) => ci.variation_id && ci.variation_id === item.variation_id) ||
          cartItems.find((ci: any) => ci.product_name === item.product_name);
        const snapItem =
          snapItems.find((si: any) => si.variation_id && si.variation_id === item.variation_id) ||
          snapItems.find((si: any) => si.product_name === item.product_name);
        const fromListings = cartItem?.product_id ? productSellerMap[cartItem.product_id] : null;
        const resolvedId = cartItem?.seller_id || snapItem?.seller_id || fromListings;
        if (resolvedId && sellers[resolvedId]) {
          seller = sellers[resolvedId];
          sellerId = resolvedId;
        } else if (resolvedId) {
          sellerId = resolvedId;
        }
      }
      if (!groups[sellerId]) groups[sellerId] = { seller, items: [] };
      groups[sellerId].items.push(item);
    });
    return Object.values(groups);
  };

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col bg-background">
        <Header />
        <main className="container flex-1 py-8 flex items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Header />
      <main className="container flex-1 py-8">
        <div className="mb-8 flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-accent/20">
            <ClipboardList className="h-6 w-6 text-accent-foreground" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-foreground">Agent Dashboard</h1>
            <p className="text-sm text-muted-foreground">Process assigned orders & assign drivers</p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 mb-8">
          {statCards.map((stat, i) => (
            <motion.div key={stat.label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="rounded-xl border bg-card p-5 shadow-sm">
              <div className="mb-1 flex items-center gap-2 text-muted-foreground">
                <stat.icon className="h-4 w-4" />
                <span className="text-xs">{stat.label}</span>
              </div>
              <p className="text-xl font-bold text-foreground">{stat.value}</p>
            </motion.div>
          ))}
        </div>

        {/* Active order */}
        {activeOrders.length > 0 && (
          <div className="mb-6">
            <h2 className="text-lg font-semibold text-foreground mb-3">Current Order</h2>
            {activeOrders.slice(0, 1).map(o => (
              <div key={o.id} className="rounded-xl border-2 border-primary/30 bg-primary/5 p-6">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <p className="font-mono text-sm text-muted-foreground">#{o.id.slice(0, 8)}</p>
                    <p className="text-lg font-bold text-foreground">{o.total?.toLocaleString()} RWF</p>
                  </div>
                  <span className={`rounded-full px-3 py-1 text-sm font-medium ${statusColors[o.status]}`}>
                    {statusLabels[o.status]}
                  </span>
                </div>
                <SupportBriefCard
                  brief={(o as any).support_brief}
                  at={(o as any).support_brief_at}
                  className="mb-3"
                />
                <DeliveryDetails
                  address={o.delivery_address}
                  order={o as any}
                  description={(o as any).delivery_description}
                  distanceKm={o.delivery_distance_km}
                  className="mb-3"
                />

                <div className="space-y-2 mb-4">
                  {o.cart_snapshot.map((item: any, i: number) => (
                    <div key={i} className="text-sm">
                      <div className="flex justify-between">
                        <span className="text-foreground">{item.product_name} × {item.quantity}</span>
                        <span className="font-medium text-foreground">{((item.quantity || 1) * (item.unit_price || 0)).toLocaleString()} RWF</span>
                      </div>
                      <CartNoteDisplay note={item.note} />
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <p className="text-sm text-muted-foreground">Commission: <span className="font-bold text-primary">{(o.agent_commission || 0).toLocaleString()} RWF</span></p>
                  <div className="flex gap-2">
                    {o.status === "assigned_to_agent" && (
                      <Button onClick={() => handleStartShopping(o)} className="rounded-xl">
                        Move to Shopping <ArrowRight className="ml-2 h-4 w-4" />
                      </Button>
                    )}
                    {o.status === "shopping" && (
                      <Button onClick={() => handleOpenPicking(o)} className="rounded-xl">
                        <Package className="mr-2 h-4 w-4" /> Pick Items
                      </Button>
                    )}
                    {o.status === "packed" && !o.driver_id && (
                      <Button variant="outline" onClick={() => { setDriverDialog(o); setDriverForm({ name: "", phone: "", email: "", plate: "", driver_id: "" }); setUseExisting(false); }} className="rounded-xl">
                        <Truck className="mr-2 h-4 w-4" /> Assign Driver
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 mb-4">
          {[
            { label: "Total Order Amount (Filtered)", value: `${filteredTotals.total.toLocaleString()} RWF`, icon: DollarSign, color: "text-primary" },
            { label: "Today's Order Amount", value: `${dailyTotals.total.toLocaleString()} RWF`, sub: `${dailyTotals.count} orders today`, icon: DollarSign, color: "text-foreground" },
            { label: "Total Refunds (Filtered)", value: `${filteredTotals.refunds.toLocaleString()} RWF`, icon: XCircle, color: "text-destructive" },
            { label: "Today's Refunds", value: `${dailyTotals.refunds.toLocaleString()} RWF`, icon: XCircle, color: "text-destructive" },
          ].map((c, i) => (
            <motion.div key={c.label} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }} className="rounded-xl border bg-card p-4 shadow-sm">
              <div className="mb-1 flex items-center gap-2 text-muted-foreground">
                <c.icon className="h-3.5 w-3.5" />
                <span className="text-[11px]">{c.label}</span>
              </div>
              <p className={`text-base font-bold ${c.color}`}>{c.value}</p>
              {c.sub && <p className="text-[10px] text-muted-foreground mt-0.5">{c.sub}</p>}
            </motion.div>
          ))}
        </div>

        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-lg font-semibold text-foreground">All Orders</h2>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={orderSearch}
              onChange={(e) => { setOrderSearch(e.target.value); setPage(1); }}
              placeholder="Search order, buyer, driver..."
              className="h-9 w-56"
            />
            <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v); setPage(1); }}>
              <SelectTrigger className="h-9 w-[160px]"><SelectValue placeholder="Status" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                {Object.entries(statusLabels).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={driverFilter} onValueChange={(v) => { setDriverFilter(v); setPage(1); }}>
              <SelectTrigger className="h-9 w-[180px]"><SelectValue placeholder="Driver" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All drivers</SelectItem>
                <SelectItem value="none">No driver assigned</SelectItem>
                {existingDrivers.map((d) => <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>)}
              </SelectContent>
            </Select>
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" size="sm" className="h-9 rounded-lg">
                  <CalendarIcon className="h-3.5 w-3.5 mr-1" /> {dateFrom ? format(dateFrom, "PP") : "From"}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar mode="single" selected={dateFrom} onSelect={(d) => { setDateFrom(d); setPage(1); }} className={cn("p-3 pointer-events-auto")} />
              </PopoverContent>
            </Popover>
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" size="sm" className="h-9 rounded-lg">
                  <CalendarIcon className="h-3.5 w-3.5 mr-1" /> {dateTo ? format(dateTo, "PP") : "To"}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar mode="single" selected={dateTo} onSelect={(d) => { setDateTo(d); setPage(1); }} className={cn("p-3 pointer-events-auto")} />
              </PopoverContent>
            </Popover>
            {(orderSearch || statusFilter !== "all" || driverFilter !== "all" || dateFrom || dateTo) && (
              <Button variant="ghost" size="sm" onClick={clearFilters} className="h-9 rounded-lg">
                <X className="h-3.5 w-3.5 mr-1" /> Clear
              </Button>
            )}
            <Button size="sm" variant="outline" onClick={() => handleExport("excel")} className="h-9 rounded-lg">
              <FileSpreadsheet className="h-4 w-4 mr-1" /> Excel
            </Button>
            <Button size="sm" variant="outline" onClick={() => handleExport("pdf")} className="h-9 rounded-lg">
              <FileText className="h-4 w-4 mr-1" /> PDF
            </Button>
          </div>
        </div>
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/50">
                <th className="px-4 py-3 text-left font-semibold text-foreground">Order</th>
                <th className="px-4 py-3 text-left font-semibold text-foreground">Buyer</th>
                <th className="px-4 py-3 text-left font-semibold text-foreground">Driver</th>
                <th className="px-4 py-3 text-left font-semibold text-foreground">Total</th>
                <th className="px-4 py-3 text-left font-semibold text-foreground">Earning</th>
                <th className="px-4 py-3 text-left font-semibold text-foreground">Refunds</th>
                <th className="px-4 py-3 text-left font-semibold text-foreground">Status</th>
                <th className="px-4 py-3 text-left font-semibold text-foreground">Date & Time</th>
                <th className="px-4 py-3 text-right font-semibold text-foreground">Actions</th>
              </tr>
            </thead>
            <tbody>
              {paginated.map(o => {
                const buyer = buyerMap[o.user_id];
                const driver = o.driver_id ? driverMap[o.driver_id] : null;
                const refundAmt = refundsByOrder[o.id] || o.refund_amount || 0;
                return (
                <tr key={o.id} className="border-b hover:bg-muted/30 transition-colors">
                  <td className="px-4 py-3 font-mono text-xs text-foreground">#{o.id.slice(0, 8)}</td>
                  <td className="px-4 py-3 text-xs">
                    <div className="font-medium text-foreground">{buyer?.full_name || "—"}</div>
                    {buyer?.phone && <div className="text-muted-foreground">{buyer.phone}</div>}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {driver ? (
                      <>
                        <div className="font-medium text-foreground flex items-center gap-1"><Truck className="h-3 w-3" />{driver.name}</div>
                        <div className="text-muted-foreground">{driver.phone} · {driver.vehicle_plate}</div>
                      </>
                    ) : <span className="text-muted-foreground italic">Not assigned</span>}
                  </td>
                  <td className="px-4 py-3 font-semibold text-foreground">{o.total?.toLocaleString()} RWF</td>
                  <td className="px-4 py-3 text-primary font-medium">{(o.agent_commission || 0).toLocaleString()} RWF</td>
                  <td className={`px-4 py-3 text-xs ${refundAmt > 0 ? "text-destructive font-medium" : "text-muted-foreground"}`}>
                    {refundAmt > 0 ? `-${refundAmt.toLocaleString()} RWF` : "—"}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${statusColors[o.status] || "bg-muted text-muted-foreground"}`}>
                      {statusLabels[o.status] || o.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{formatDateTime(o.created_at)}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => { setDetailOrder(o); fetchSellersForOrder(o); }}>
                        <Eye className="h-4 w-4" />
                      </Button>
                      {o.status === "assigned_to_agent" && (
                        <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => handleStartShopping(o)}>
                          <ArrowRight className="h-3 w-3 mr-1" /> Shop
                        </Button>
                      )}
                      {o.status === "shopping" && (
                        <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => handleOpenPicking(o)}>
                          <Package className="h-3 w-3 mr-1" /> Pick
                        </Button>
                      )}
                      {o.status === "packed" && !o.driver_id && (
                        <Button size="sm" variant="default" className="h-8 text-xs" onClick={() => { setDriverDialog(o); setDriverForm({ name: "", phone: "", email: "", plate: "", driver_id: "" }); setUseExisting(false); }}>
                          <Truck className="h-3 w-3 mr-1" /> Driver
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
                );
              })}
              {paginated.length === 0 && (
                <tr><td colSpan={9} className="px-4 py-8 text-center text-muted-foreground">No orders match the current filters</td></tr>
              )}
            </tbody>
            <tfoot>
              <tr className="border-t-2 bg-muted/40 font-semibold text-xs">
                <td className="px-4 py-2" colSpan={3}>Totals ({filteredOrders.length} orders)</td>
                <td className="px-4 py-2 text-foreground">{filteredTotals.total.toLocaleString()} RWF</td>
                <td className="px-4 py-2 text-primary">{filteredTotals.commission.toLocaleString()} RWF</td>
                <td className="px-4 py-2 text-destructive">{filteredTotals.refunds > 0 ? `-${filteredTotals.refunds.toLocaleString()} RWF` : "—"}</td>
                <td className="px-4 py-2" colSpan={3}></td>
              </tr>
            </tfoot>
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

        <div className="mt-8">
          <EarningsChart
            orders={orders}
            earningsField="agent_commission"
            earningsLabel="Earning"
            secondaryField="total"
            secondaryLabel="Order Value"
          />
        </div>
      </main>
      <Footer />

      {/* Detail Dialog — products grouped by seller, refunded items highlighted */}
      <Dialog open={!!detailOrder} onOpenChange={() => setDetailOrder(null)}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Order #{detailOrder?.id.slice(0, 8)}</DialogTitle>
            <DialogDescription>Your earning: {(detailOrder?.agent_commission || 0).toLocaleString()} RWF</DialogDescription>
          </DialogHeader>
          {detailOrder && (() => {
            const refundSources = [
              ...detailRefunds.flatMap((r: any) => r.refund_items || []),
              ...detailItemStatuses.filter((s: any) => s.status === "not_available"),
            ];
            const adjusted = getAdjustedOrderFinancials(detailOrder, refundSources);
            const refundLookup = createRefundLookup(detailRefunds, detailItemStatuses);
            return (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2 text-sm">
                <div><span className="text-muted-foreground">Total:</span> <span className="font-bold ml-1 text-foreground">{detailOrder.total?.toLocaleString()} RWF</span></div>
                <div><span className="text-muted-foreground">Status:</span> <span className={`ml-1 rounded-full px-2 py-0.5 text-xs font-medium ${statusColors[detailOrder.status]}`}>{statusLabels[detailOrder.status]}</span></div>
                <div><span className="text-muted-foreground">Your Earning:</span> <span className="font-semibold ml-1 text-foreground">{adjusted.agentCommission.toLocaleString()} RWF</span></div>
                {adjusted.refundTotal > 0 && (
                  <div className="col-span-2"><span className="text-muted-foreground">Refunds:</span> <span className="font-bold ml-1 text-destructive">-{adjusted.refundTotal.toLocaleString()} RWF</span></div>
                )}
              </div>
              <SupportBriefCard
                brief={(detailOrder as any).support_brief}
                at={(detailOrder as any).support_brief_at}
              />
              <DeliveryDetails
                address={detailOrder.delivery_address}
                order={detailOrder as any}
                description={(detailOrder as any).delivery_description}
                distanceKm={detailOrder.delivery_distance_km}
              />

              {(detailBuyer || detailDriver) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {detailBuyer && (
                    <div className="rounded-lg border p-3">
                      <p className="text-xs font-medium text-muted-foreground">Buyer</p>
                      <p className="text-sm font-semibold text-foreground">{detailBuyer.full_name}</p>
                      {detailBuyer.phone && (
                        <p className="text-xs text-muted-foreground flex items-center gap-1"><Phone className="h-3 w-3" />{detailBuyer.phone}</p>
                      )}
                      {detailBuyer.email && (
                        <p className="text-xs text-muted-foreground flex items-center gap-1"><Mail className="h-3 w-3" />{detailBuyer.email}</p>
                      )}
                    </div>
                  )}
                  {detailDriver && (
                    <div className="rounded-lg border p-3">
                      <p className="text-xs font-medium text-muted-foreground">Driver</p>
                      <p className="text-sm font-semibold text-foreground flex items-center gap-1"><Truck className="h-3 w-3" />{detailDriver.name}</p>
                      {detailDriver.phone && (
                        <p className="text-xs text-muted-foreground flex items-center gap-1"><Phone className="h-3 w-3" />{detailDriver.phone}</p>
                      )}
                      {detailDriver.vehicle_plate && (
                        <p className="text-xs text-muted-foreground">Plate: {detailDriver.vehicle_plate}</p>
                      )}
                    </div>
                  )}
                </div>
              )}
              <h4 className="font-semibold text-foreground">Shopping List</h4>
              <div className="space-y-3 max-h-[300px] overflow-y-auto">
                {(() => {
                  // Group adjusted items by seller for consistent refund-aware display
                  const groupsMap: Record<string, { seller: SellerProfile | null; sellerId: string; items: any[] }> = {};
                  adjusted.items.forEach((item: any) => {
                    const sid = item.sellerId || (item.productId ? detailListingMap[item.productId] : "") || "unknown";
                    if (!groupsMap[sid]) {
                      groupsMap[sid] = { seller: detailSellers[sid] || null, sellerId: sid, items: [] };
                    }
                    groupsMap[sid].items.push(item);
                  });
                  const groups = Object.values(groupsMap);
                  return groups.map((group, gi) => {
                    const sellerRefund = group.items.reduce((s: number, i: any) => s + (i.isRefunded ? i.refundAmt : 0), 0);
                    const sellerName = group.seller?.full_name || (group.sellerId && group.sellerId !== "unknown" ? "Seller" : "Seller (unassigned)");
                    return (
                      <div key={gi} className="space-y-2">
                        <div className="flex items-center gap-2 border-b pb-1 flex-wrap">
                          <span className="text-xs font-semibold text-foreground">🏪 {sellerName}</span>
                          {group.seller?.phone && (
                            <span className="text-[10px] text-muted-foreground flex items-center gap-0.5"><Phone className="h-2.5 w-2.5" />{group.seller.phone}</span>
                          )}
                          {group.seller?.email && (
                            <span className="text-[10px] text-muted-foreground flex items-center gap-0.5"><Mail className="h-2.5 w-2.5" />{group.seller.email}</span>
                          )}
                        </div>
                        {group.items.map((item: any, i: number) => (
                          <div key={i} className={`rounded-lg border p-3 ${item.isRefunded ? "border-destructive/40 bg-destructive/5" : ""}`}>
                            <div className="flex justify-between">
                              <div className="flex items-center gap-2">
                                <p className="font-medium text-foreground">{item.productName}</p>
                                {item.isRefunded && <Badge variant="destructive" className="text-[10px] h-5">Refunded</Badge>}
                              </div>
                              <span className={`font-semibold ${item.isRefunded ? "text-destructive line-through" : "text-foreground"}`}>
                                {(item.quantity * item.buyerPrice).toLocaleString()} RWF
                              </span>
                            </div>
                            <p className="text-xs text-muted-foreground">{item.quantity} × {item.unitQuantity || 1} {item.unit} @ {item.buyerPrice?.toLocaleString()} RWF</p>
                          </div>
                        ))}
                        {sellerRefund > 0 && (
                          <div className="flex justify-end text-[11px] px-1">
                            <span className="text-destructive">Refund: -{sellerRefund.toLocaleString()} RWF</span>
                          </div>
                        )}
                      </div>
                    );
                  });
                })()}
              </div>
            </div>
            );
          })()}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDetailOrder(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Item Picking Dialog — grouped by seller, no duplicates */}
      <Dialog open={!!pickingOrder} onOpenChange={() => setPickingOrder(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Pick Items — Order #{pickingOrder?.id.slice(0, 8)}</DialogTitle>
            <DialogDescription>Mark each item as Picked or Not Available</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 max-h-[400px] overflow-y-auto">
            {(() => {
              const groups = groupItemStatusesBySeller(itemStatuses, pickingSellers, pickingOrder, pickingProductSellerMap);
              return groups.map((group, gi) => (
                <div key={gi} className="space-y-2">
                  <div className="flex items-center gap-2 border-b pb-1 flex-wrap">
                    <span className="text-xs font-semibold text-foreground">
                      🏪 {pickingSellersLoading ? "Loading seller…" : (group.seller?.full_name || "Unassigned seller")}
                    </span>
                    {group.seller?.phone && (
                      <span className="text-[10px] text-muted-foreground flex items-center gap-0.5"><Phone className="h-2.5 w-2.5" />{group.seller.phone}</span>
                    )}
                    {group.seller?.email && (
                      <span className="text-[10px] text-muted-foreground flex items-center gap-0.5"><Mail className="h-2.5 w-2.5" />{group.seller.email}</span>
                    )}
                  </div>
                  {group.items.map(item => {
                    const busy = itemSubmitting[item.id];
                    return (
                    <div key={item.id} className={`rounded-xl border p-4 ${
                      item.status === "picked" ? "border-primary/30 bg-primary/5" :
                      item.status === "not_available" ? "border-destructive/30 bg-destructive/5" :
                      "bg-card"
                    }`}>
                      <div className="flex items-start justify-between">
                        <div>
                          <p className="font-medium text-foreground">{item.product_name}</p>
                          <p className="text-xs text-muted-foreground">{item.quantity} × {item.unit_price?.toLocaleString()} RWF ({item.unit})</p>
                        </div>
                        <Badge variant={item.status === "picked" ? "default" : item.status === "not_available" ? "destructive" : "secondary"} className="capitalize text-xs">
                          {item.status === "not_available" ? "N/A" : item.status}
                        </Badge>
                      </div>
                      {item.status === "pending" && (
                        <div className="flex gap-2 mt-3">
                          <Button size="sm" className="flex-1 rounded-xl" disabled={!!busy} onClick={() => handleItemStatus(item.id, "picked")}>
                            {busy === "picked" ? <Loader2 className="h-3 w-3 mr-1 animate-spin" /> : <Check className="h-3 w-3 mr-1" />} Picked
                          </Button>
                          <Button size="sm" variant="destructive" className="flex-1 rounded-xl" disabled={!!busy} onClick={() => handleItemStatus(item.id, "not_available")}>
                            {busy === "not_available" ? <Loader2 className="h-3 w-3 mr-1 animate-spin" /> : <XCircle className="h-3 w-3 mr-1" />} Not Available
                          </Button>
                        </div>
                      )}
                      {item.status === "picked" && (
                        <div className="flex gap-2 mt-3">
                          <Button size="sm" variant="destructive" className="flex-1 rounded-xl text-xs" disabled={!!busy} onClick={() => handleItemStatus(item.id, "not_available")}>
                            {busy === "not_available" ? <Loader2 className="h-3 w-3 mr-1 animate-spin" /> : <XCircle className="h-3 w-3 mr-1" />} Mark Not Available
                          </Button>
                        </div>
                      )}
                      {item.status === "not_available" && (
                        <div className="mt-2 space-y-1">
                          <p className="text-xs text-destructive">Refund: {((item.refund_amount || 0) > 0 ? item.refund_amount : (item.unit_price || 0) * (item.quantity || 1)).toLocaleString()} RWF</p>
                          <Button size="sm" className="rounded-xl text-xs" disabled={!!busy} onClick={() => handleItemStatus(item.id, "picked")}>
                            {busy === "picked" ? <Loader2 className="h-3 w-3 mr-1 animate-spin" /> : <Check className="h-3 w-3 mr-1" />} Change to Picked
                          </Button>
                        </div>
                      )}
                    </div>
                    );
                  })}
                </div>
              ));
            })()}
          </div>
          {itemStatuses.length > 0 && itemStatuses.every(i => i.status !== "pending") && (
            <div className="rounded-lg border bg-muted/50 p-3 text-sm">
              <p className="text-foreground font-medium">Summary:</p>
              <p className="text-muted-foreground">
                ✅ Picked: {itemStatuses.filter(i => i.status === "picked").length} items •
                ❌ Unavailable: {itemStatuses.filter(i => i.status === "not_available").length} items
              </p>
              {itemStatuses.some(i => i.status === "not_available") && (
                <p className="text-destructive font-medium mt-1">
                  Total Refund: {itemStatuses.filter(i => i.status === "not_available").reduce((s, i) => s + (i.refund_amount || (i.unit_price || 0) * (i.quantity || 1)), 0).toLocaleString()} RWF
                </p>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setPickingOrder(null)} disabled={finishSubmitting}>Cancel</Button>
            <Button
              onClick={handleFinishPicking}
              disabled={itemStatuses.some(i => i.status === "pending") || finishSubmitting}
            >
              {finishSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Package className="mr-2 h-4 w-4" />}
              {finishSubmitting ? "Packing…" : "Finish & Pack Order"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Assign Driver Dialog */}
      <Dialog open={!!driverDialog} onOpenChange={() => setDriverDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Assign Driver</DialogTitle>
            <DialogDescription>Assign a driver for order #{driverDialog?.id.slice(0, 8)}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex gap-2">
              <Button variant={!useExisting ? "default" : "outline"} size="sm" onClick={() => setUseExisting(false)}>New Driver</Button>
              <Button variant={useExisting ? "default" : "outline"} size="sm" onClick={() => setUseExisting(true)}>Existing Driver</Button>
            </div>
            {useExisting ? (
              <Select value={driverForm.driver_id} onValueChange={v => setDriverForm(f => ({ ...f, driver_id: v }))}>
                <SelectTrigger><SelectValue placeholder="Select driver..." /></SelectTrigger>
                <SelectContent>
                  {existingDrivers.map(d => (
                    <SelectItem key={d.id} value={d.id}>{d.name} — {d.vehicle_plate}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <div className="space-y-3">
                <div>
                  <Label>Driver Name</Label>
                  <Input value={driverForm.name} onChange={e => setDriverForm(f => ({ ...f, name: e.target.value }))} className="mt-1" />
                </div>
                <div>
                  <Label>Phone Number</Label>
                  <Input value={driverForm.phone} onChange={e => setDriverForm(f => ({ ...f, phone: e.target.value }))} className="mt-1" placeholder="0788123456" />
                  <p className="text-xs text-muted-foreground mt-1">A one-time random password will be generated and shown once after registration</p>
                </div>
                <div>
                  <Label>Vehicle Plate</Label>
                  <Input value={driverForm.plate} onChange={e => setDriverForm(f => ({ ...f, plate: e.target.value }))} className="mt-1" placeholder="RAD 123A" />
                </div>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDriverDialog(null)}>Cancel</Button>
            <Button onClick={handleAssignDriver}>
              <Truck className="mr-2 h-4 w-4" /> Assign & Start Delivery
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AgentDashboard;
