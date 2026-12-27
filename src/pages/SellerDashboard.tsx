import { useState, useEffect } from "react";
import CartNoteDisplay from "@/components/orders/CartNoteDisplay";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import { supabase } from "@/integrations/supabase/client";
import SellerImageUpload, { deleteReplacedSellerImage, type UploadedImage } from "@/components/seller/SellerImageUpload";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { Store, Package, DollarSign, Truck, Eye, EyeOff, Lock, Unlock, Search, ChevronLeft, ChevronRight, Edit, Save, Trash2, ClipboardList, Wallet, BarChart3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { motion } from "framer-motion";
import EarningsChart from "@/components/dashboard/EarningsChart";
import TransactionsReport from "@/components/reports/TransactionsReport";
import SellerCatalog from "@/components/seller/SellerCatalog";

const statusColors: Record<string, string> = {
  pending_payment: "bg-amber-100 text-amber-800",
  payment_confirmed: "bg-blue-100 text-blue-800",
  assigned_to_agent: "bg-secondary/20 text-secondary-foreground",
  shopping: "bg-primary/10 text-primary",
  packed: "bg-accent/10 text-accent-foreground",
  in_delivery: "bg-purple-100 text-purple-800",
  delivered: "bg-primary/20 text-primary",
  buyer_confirmed: "bg-primary/30 text-primary",
  cancelled: "bg-destructive/10 text-destructive",
};
const statusLabels: Record<string, string> = {
  pending_payment: "Pending Payment", payment_confirmed: "Payment Confirmed",
  assigned_to_agent: "Assigned to Agent", shopping: "Agent Shopping",
  packed: "Packed", in_delivery: "In Delivery", delivered: "Delivered", buyer_confirmed: "Confirmed", cancelled: "Cancelled",
};

const SellerDashboard = () => {
  const { user } = useAuth();
  const [tab, setTab] = useState<"orders" | "products" | "catalog" | "transactions" | "analytics">("orders");
  const [orders, setOrders] = useState<any[]>([]);
  const [listings, setListings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({ products: 0, ordersToday: 0, revenue: 0, deliveries: 0 });

  // Product editing
  const [editListing, setEditListing] = useState<any>(null);
  const [editPrices, setEditPrices] = useState<Record<string, string>>({});
  const [editNewPrice, setEditNewPrice] = useState("");
  const [editNewUnit, setEditNewUnit] = useState("piece");
  const [editNewQuantity, setEditNewQuantity] = useState("1");
  const [editStatus, setEditStatus] = useState("");
  const [editAllowAmount, setEditAllowAmount] = useState(false);
  const [editMinAmount, setEditMinAmount] = useState("");
  const [editMaxAmount, setEditMaxAmount] = useState("");
  const [editClosed, setEditClosed] = useState(false);
  const [editClosedNote, setEditClosedNote] = useState("");
  const [bulkBusy, setBulkBusy] = useState(false);
  const [editListingImage, setEditListingImage] = useState<UploadedImage | null>(null);
  const [editVarImages, setEditVarImages] = useState<Record<string, UploadedImage | null>>({});
  const [variationToDelete, setVariationToDelete] = useState<any>(null);
  const [deletingVariation, setDeletingVariation] = useState(false);
  const [listingToDelete, setListingToDelete] = useState<any>(null);
  const [deletingListing, setDeletingListing] = useState(false);

  // Seller payment account
  const [payAccount, setPayAccount] = useState<any>({ momo_number: "", momo_name: "", direct_payment_enabled: false, approved: false });
  const [savingPay, setSavingPay] = useState(false);

  const [detailOrder, setDetailOrder] = useState<any>(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 10;

  const fetchData = async () => {
    if (!user) return;
    setLoading(true);

    const [{ data: myListings }, { data: ordersData }, { data: profiles }] = await Promise.all([
      supabase.from("product_market_listings").select("*, products(id, name, image_url, allow_amount_request, min_request_amount, max_request_amount), markets(name)").eq("seller_id", user.id),
      supabase.from("orders").select("*").order("created_at", { ascending: false }),
      supabase.from("profiles").select("user_id, full_name, email"),
    ]);

    // Build set of seller's variation IDs (more precise than product_id since same product can have multiple sellers)
    const myVariationIds = new Set<string>();
    const { data: myVariations } = await supabase
      .from("product_variations")
      .select("id, listing_id, price, quantity, unit, option_title")
      .in("listing_id", (myListings || []).map((l: any) => l.id));
    (myVariations || []).forEach((v: any) => myVariationIds.add(v.id?.toString()));
    const variationsByListing = new Map<string, any[]>();
    (myVariations || []).forEach((variation: any) => {
      const listingVariations = variationsByListing.get(variation.listing_id) || [];
      listingVariations.push(variation);
      variationsByListing.set(variation.listing_id, listingVariations);
    });
    setListings((myListings || []).map((listing: any) => ({
      ...listing,
      variations: variationsByListing.get(listing.id) || [],
    })));
    const myMarketIds = (myListings || []).map((l: any) => l.market_id?.toString());

    // Filter orders: only items where seller_id matches OR variation_id is in seller's variations
    const sellerOrders = (ordersData || [])
      .filter((o: any) => myMarketIds.includes(o.market_id?.toString()))
      .map((o: any) => {
        const allItems = Array.isArray(o.cart_snapshot) ? o.cart_snapshot : [];
        // Match strictly by seller_id (preferred) or variation_id (fallback)
        const sellerItems = allItems.filter((item: any) => {
          if (item.seller_id) return item.seller_id === user.id;
          return myVariationIds.has(item.variation_id?.toString());
        });
        return { ...o, cart_snapshot: sellerItems };
      })
      .filter((o: any) => o.cart_snapshot.length > 0);

    const nameMap = new Map<string, string>();
    if (sellerOrders.length > 0) {
      const { data: names } = await (supabase as any).rpc("seller_order_buyer_names", {
        _order_ids: sellerOrders.map((o: any) => o.id),
      });
      (names || []).forEach((n: any) => { if (n.full_name) nameMap.set(n.order_id, n.full_name); });
    }
    const enrichedOrders = sellerOrders.map((o: any) => {
      const profile = profiles?.find((p: any) => p.user_id === o.user_id);
      return { ...o, buyer_name: nameMap.get(o.id) || profile?.full_name || "Customer" };
    });
    setOrders(enrichedOrders);

    const today = new Date().toISOString().split("T")[0];
    const todayOrders = enrichedOrders.filter(o => o.created_at.startsWith(today));
    setStats({
      products: myListings?.length || 0,
      ordersToday: todayOrders.length,
      revenue: enrichedOrders.filter(o => ["delivered", "buyer_confirmed"].includes(o.status)).reduce((s: number, o: any) => s + (o.total || 0), 0),
      deliveries: enrichedOrders.filter(o => o.status === "in_delivery").length,
    });
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, [user]);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data } = await (supabase as any)
        .from("seller_payment_accounts").select("*").eq("seller_id", user.id).maybeSingle();
      if (data) setPayAccount(data);
    })();
  }, [user]);

  const savePaymentAccount = async () => {
    if (!user) return;
    setSavingPay(true);
    const { error } = await (supabase as any).from("seller_payment_accounts").upsert({
      seller_id: user.id,
      momo_number: (payAccount.momo_number || "").trim(),
      momo_name: (payAccount.momo_name || "").trim(),
      direct_payment_enabled: !!payAccount.direct_payment_enabled,
    }, { onConflict: "seller_id" });
    setSavingPay(false);
    if (error) { toast.error("Could not save payment details"); return; }
    toast.success("Payment details saved");
  };

  const bulkUpdate = async (updates: Record<string, any>, successMsg: string) => {
    if (!user || listings.length === 0) return;
    setBulkBusy(true);
    const { error } = await (supabase as any)
      .from("product_market_listings")
      .update(updates)
      .eq("seller_id", user.id);
    setBulkBusy(false);
    if (error) { toast.error("Could not update your products"); return; }
    toast.success(successMsg);
    fetchData();
  };

  const handleUpdateListing = async () => {
    if (!editListing) return;
    const updates: any = {};
    if (editStatus) updates.status = editStatus;
    updates.closed = editClosed;
    updates.closed_note = editClosed ? (editClosedNote.trim() || null) : null;

    const { error } = await supabase.from("product_market_listings").update(updates).eq("id", editListing.id);
    if (error) { toast.error("Failed to update listing"); return; }

    // Listing photo (seller's own) — replace safely, then remove the old Cloudinary asset
    const oldListingPid = editListing.seller_image_public_id || null;
    if ((editListingImage?.url || null) !== (editListing.seller_image_url || null)) {
      const { error: liErr } = await (supabase as any).from("product_market_listings").update({
        seller_image_url: editListingImage?.url || null,
        seller_image_public_id: editListingImage?.public_id || null,
      }).eq("id", editListing.id).eq("seller_id", user!.id);
      if (liErr) { toast.error("Could not save the photo"); return; }
      if (oldListingPid && oldListingPid !== editListingImage?.public_id) {
        await deleteReplacedSellerImage("listing", editListing.id, oldListingPid);
      }
    }
    // Option photos
    for (const v of editListing.variations || []) {
      const next = editVarImages[v.id] ?? null;
      if ((next?.url || null) === (v.option_image || null)) continue;
      const { error: vErr } = await (supabase as any).from("product_variations").update({
        option_image: next?.url || null,
        option_image_public_id: next?.public_id || null,
      }).eq("id", v.id);
      if (vErr) { toast.error(`Could not save an option photo: ${vErr.message}`); return; }
      if (v.option_image_public_id && v.option_image_public_id !== next?.public_id) {
        await deleteReplacedSellerImage("variation", v.id, v.option_image_public_id);
      }
    }

    for (const variation of editListing.variations || []) {
      const priceText = editPrices[variation.id];
      const price = Number(priceText);
      if (!priceText || !Number.isSafeInteger(price) || price <= 0) {
        toast.error("Each price option must be a whole RWF amount greater than zero");
        return;
      }
      if (price !== Number(variation.price)) {
        const { error: priceError } = await supabase.from("product_variations")
          .update({ price }).eq("id", variation.id).eq("listing_id", editListing.id);
        if (priceError) { toast.error(`Could not save option price: ${priceError.message}`); return; }
      }
    }
    // An empty variation list is valid: sellers can remove every price option.
    // Only create a replacement option when they enter a new price explicitly.
    if (!(editListing.variations || []).length && editNewPrice.trim()) {
      const price = Number(editNewPrice);
      const quantity = Number(editNewQuantity);
      if (!Number.isSafeInteger(price) || price <= 0 || !Number.isFinite(quantity) || quantity <= 0 || !editNewUnit) {
        toast.error("Enter a whole RWF price greater than zero, quantity, and unit for this listing");
        return;
      }
      const { error: optionError } = await supabase.from("product_variations").insert({
        listing_id: editListing.id,
        unit: editNewUnit,
        quantity,
        price,
      });
      if (optionError) { toast.error(`Could not add a price option: ${optionError.message}`); return; }
    }

    // Update allow_amount_request + min/max on the product
    if (editListing.product_id) {
      const minAmt = editAllowAmount && editMinAmount !== "" ? Number(editMinAmount) : null;
      const maxAmt = editAllowAmount && editMaxAmount !== "" ? Number(editMaxAmount) : null;
      if (editAllowAmount && minAmt != null && maxAmt != null && minAmt > maxAmt) {
        toast.error("Minimum amount cannot exceed maximum"); return;
      }
      await supabase.from("products").update({
        allow_amount_request: editAllowAmount,
        min_request_amount: minAmt,
        max_request_amount: maxAmt,
      }).eq("id", editListing.product_id);
    }

    toast.success("Product listing updated");
    setEditListing(null);
    fetchData();
  };

  const handleDeleteVariation = async () => {
    if (!editListing || !variationToDelete) return;
    setDeletingVariation(true);
    const { error } = await supabase.from("product_variations")
      .delete().eq("id", variationToDelete.id).eq("listing_id", editListing.id);
    setDeletingVariation(false);
    if (error) { toast.error(`Could not remove price option: ${error.message}`); return; }

    const variationId = variationToDelete.id;
    setEditListing((current: any) => current ? {
      ...current,
      variations: current.variations.filter((variation: any) => variation.id !== variationId),
    } : current);
    setListings((current) => current.map((listing) => listing.id === editListing.id ? {
      ...listing,
      variations: (listing.variations || []).filter((variation: any) => variation.id !== variationId),
    } : listing));
    setEditPrices((current) => { const next = { ...current }; delete next[variationId]; return next; });
    setEditVarImages((current) => { const next = { ...current }; delete next[variationId]; return next; });
    setVariationToDelete(null);
    toast.success("Price option removed");
  };

  const handleDeleteListing = async () => {
    if (!listingToDelete || !user) return;
    setDeletingListing(true);
    const { error } = await supabase.from("product_market_listings")
      .delete().eq("id", listingToDelete.id).eq("seller_id", user.id);
    setDeletingListing(false);
    if (error) { toast.error(`Could not remove product from your shop: ${error.message}`); return; }
    setListings((current) => current.filter((listing) => listing.id !== listingToDelete.id));
    setListingToDelete(null);
    toast.success("Product removed from your shop");
  };

  const filteredOrders = orders.filter(o => {
    if (!search) return true;
    const s = search.toLowerCase();
    return o.buyer_name?.toLowerCase().includes(s) || o.id.includes(s) || o.status.includes(s);
  });
  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / PAGE_SIZE));
  const paginated = filteredOrders.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const statCards = [
    { label: "My Listings", value: stats.products, icon: Package },
    { label: "Orders Today", value: stats.ordersToday, icon: Store },
    { label: "Revenue (Delivered)", value: `${stats.revenue.toLocaleString()} RWF`, icon: DollarSign },
    { label: "In Delivery", value: stats.deliveries, icon: Truck },
  ];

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

  const sellerTabs = [
    { key: "orders" as const, label: "Orders", icon: ClipboardList, hint: "Track and manage incoming orders" },
    { key: "products" as const, label: "Products", icon: Package, hint: "Your shop listings and payment settings" },
    { key: "catalog" as const, label: "Catalog", icon: Store, hint: "Add products from the catalog to your shop" },
    { key: "transactions" as const, label: "Transactions", shortLabel: "Payouts", icon: Wallet, hint: "Your payment records and payouts" },
    { key: "analytics" as const, label: "Analytics", icon: BarChart3, hint: "Revenue and performance overview" },
  ];
  const activeTab = sellerTabs.find((t) => t.key === tab) ?? sellerTabs[0];
  const selectTab = (next: typeof tab) => {
    setTab(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Header />
      <main className="container flex-1 px-3 pb-28 pt-4 sm:px-4 sm:py-8 md:pb-8">
        <div className="mb-5 overflow-hidden rounded-3xl border border-border/70 bg-gradient-to-br from-accent via-background to-brand-citrus/15 p-4 shadow-soft sm:mb-8 sm:p-6">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-soft sm:h-14 sm:w-14">
              <Store className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-primary/80">Seller hub</p>
              <h1 className="text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">Seller Dashboard</h1>
              <p className="text-xs text-muted-foreground sm:text-sm">Manage your products &amp; orders</p>
            </div>
          </div>
        </div>

        <div className="mb-5 grid grid-cols-2 gap-2.5 sm:mb-8 sm:gap-4 lg:grid-cols-4">
          {statCards.map((stat, i) => (
            <motion.div key={stat.label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="rounded-2xl border border-border/70 bg-card p-3.5 shadow-soft sm:p-5">
              <div className="mb-2 flex items-center gap-2 text-muted-foreground">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-accent text-primary">
                  <stat.icon className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span className="text-[10px] font-semibold uppercase leading-tight tracking-wide sm:text-xs">{stat.label}</span>
              </div>
              <p className="break-words text-base font-extrabold leading-tight text-foreground sm:text-xl">{stat.value}</p>
            </motion.div>
          ))}
        </div>

        {/* Desktop tabs */}
        <div className="mb-6 hidden gap-1.5 overflow-x-auto rounded-2xl border border-border/70 bg-card p-1.5 shadow-soft md:flex">
          {sellerTabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => selectTab(t.key)}
                className={`inline-flex items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-sm font-semibold transition-all ${
                  active ? "bg-primary text-primary-foreground shadow-soft" : "text-muted-foreground hover:bg-accent hover:text-primary"
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Mobile active tab heading */}
        <div className="mb-4 flex items-center justify-between gap-3 md:hidden">
          <div className="min-w-0">
            <h2 className="text-lg font-extrabold tracking-tight text-foreground">{activeTab.label}</h2>
            <p className="text-xs text-muted-foreground">{activeTab.hint}</p>
          </div>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-accent text-primary">
            <activeTab.icon className="h-5 w-5" aria-hidden="true" />
          </span>
        </div>

        {tab === "orders" && (
          <div>
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <div className="relative w-full max-w-none sm:max-w-sm">
                <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} placeholder="Search orders..." className="h-11 rounded-full bg-card pl-10 sm:h-10" />
              </div>
            </div>

            {/* Mobile order cards */}
            <div className="space-y-2.5 md:hidden">
              {paginated.map(o => (
                <article key={o.id} className="rounded-2xl border border-border/70 bg-card p-3.5 shadow-soft">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono text-[11px] text-muted-foreground">#{o.id.slice(0, 8)}</p>
                      <p className="mt-0.5 truncate text-sm font-bold text-foreground">{o.buyer_name}</p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${statusColors[o.status] || "bg-muted text-muted-foreground"}`}>
                      {statusLabels[o.status] || o.status}
                    </span>
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-border/60 pt-2.5">
                    <div className="min-w-0">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Total</p>
                      <p className="text-sm font-extrabold text-foreground">{o.total?.toLocaleString()} RWF</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="text-[11px] text-muted-foreground">{new Date(o.created_at).toLocaleDateString()}</span>
                      <Button size="sm" variant="outline" className="h-8 rounded-full border-primary/20 px-3 text-xs text-primary shadow-soft" onClick={() => setDetailOrder(o)}>
                        <Eye className="mr-1 h-3.5 w-3.5" aria-hidden="true" /> View
                      </Button>
                    </div>
                  </div>
                </article>
              ))}
              {paginated.length === 0 && (
                <div className="rounded-2xl border border-dashed border-border bg-card/60 p-6 text-center text-sm text-muted-foreground">
                  No orders found
                </div>
              )}
            </div>

            {/* Desktop orders table */}
            <div className="hidden overflow-x-auto rounded-2xl border border-border/70 bg-card shadow-soft md:block">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/50">
                    <th className="px-4 py-3 text-left font-semibold text-foreground">Order</th>
                    <th className="px-4 py-3 text-left font-semibold text-foreground">Buyer</th>
                    <th className="px-4 py-3 text-left font-semibold text-foreground">Total</th>
                    <th className="px-4 py-3 text-left font-semibold text-foreground">Status</th>
                    <th className="px-4 py-3 text-left font-semibold text-foreground">Date</th>
                    <th className="px-4 py-3 text-right font-semibold text-foreground">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {paginated.map(o => (
                    <tr key={o.id} className="border-b hover:bg-muted/30 transition-colors">
                      <td className="px-4 py-3 font-mono text-xs">#{o.id.slice(0, 8)}</td>
                      <td className="px-4 py-3 text-foreground">{o.buyer_name}</td>
                      <td className="px-4 py-3 font-semibold text-foreground">{o.total?.toLocaleString()} RWF</td>
                      <td className="px-4 py-3">
                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${statusColors[o.status] || "bg-muted text-muted-foreground"}`}>
                          {statusLabels[o.status] || o.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">{new Date(o.created_at).toLocaleDateString()}</td>
                      <td className="px-4 py-3">
                        <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setDetailOrder(o)}>
                          <Eye className="h-4 w-4" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                  {paginated.length === 0 && (
                    <tr><td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">No orders found</td></tr>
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
          </div>
        )}

        {tab === "products" && (
          <div>
            <div className="mb-4 rounded-2xl border border-border/70 bg-card p-4 shadow-soft sm:mb-5 sm:p-5">
              <div className="mb-1 flex flex-wrap items-center gap-2">
                <DollarSign className="h-4 w-4 text-primary" />
                <h3 className="font-semibold text-foreground">My Mobile Money account</h3>
                {payAccount.approved
                  ? <Badge className="text-[10px]">Approved</Badge>
                  : <Badge variant="secondary" className="text-[10px]">Awaiting admin approval</Badge>}
              </div>
              <p className="mb-3 text-xs text-muted-foreground">
                If the admin allows direct payments, buyers ordering only your products will send money here.
                Otherwise they pay the platform number and you are settled through your wallet.
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label className="text-xs">MoMo number</Label>
                  <Input value={payAccount.momo_number || ""} onChange={e => setPayAccount({ ...payAccount, momo_number: e.target.value })} placeholder="07…" className="mt-1" />
                </div>
                <div>
                  <Label className="text-xs">Registered name</Label>
                  <Input value={payAccount.momo_name || ""} onChange={e => setPayAccount({ ...payAccount, momo_name: e.target.value })} placeholder="Name on the MoMo account" className="mt-1" />
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Switch checked={!!payAccount.direct_payment_enabled} onCheckedChange={v => setPayAccount({ ...payAccount, direct_payment_enabled: v })} />
                  <Label className="text-xs">Accept direct payments from buyers</Label>
                </div>
                <Button size="sm" className="h-9 rounded-xl" onClick={savePaymentAccount} disabled={savingPay}>
                  <Save className="mr-1 h-3.5 w-3.5" /> Save
                </Button>
              </div>
            </div>
            {listings.length > 0 && (
              <div className="mb-4 rounded-2xl border border-border/70 bg-card p-4 shadow-soft">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="font-semibold text-foreground">Shop controls</h3>
                    <p className="text-xs text-muted-foreground">
                      Lock all your products in one click (buyers can see them but can't add to cart), or hide them completely from the shop.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" disabled={bulkBusy} onClick={() => bulkUpdate({ closed: true }, "All your products are locked")}>
                      <Lock className="mr-1 h-3.5 w-3.5" /> Lock all
                    </Button>
                    <Button size="sm" variant="outline" disabled={bulkBusy} onClick={() => bulkUpdate({ closed: false }, "All your products are open")}>
                      <Unlock className="mr-1 h-3.5 w-3.5" /> Unlock all
                    </Button>
                    <Button size="sm" variant="outline" disabled={bulkBusy} onClick={() => bulkUpdate({ status: "hidden" }, "All your products are hidden from the shop")}>
                      <EyeOff className="mr-1 h-3.5 w-3.5" /> Hide all
                    </Button>
                    <Button size="sm" disabled={bulkBusy} onClick={() => bulkUpdate({ status: "active" }, "All your products are visible again")}>
                      <Eye className="mr-1 h-3.5 w-3.5" /> Show all
                    </Button>
                  </div>
                </div>
              </div>
            )}
             <div className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">

              {listings.map(l => {
                const productImage = l.seller_image_url || l.products?.image_url;
                return (
                <div key={l.id} className="rounded-2xl border border-border/70 bg-card p-4 shadow-soft">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      {productImage ? (
                        <img src={productImage} alt={l.products?.name || "Product"}
                          className="h-16 w-16 shrink-0 rounded-lg border object-cover" />
                      ) : (
                        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg border bg-muted">
                          <Package className="h-6 w-6 text-muted-foreground" />
                        </div>
                      )}
                      <div className="min-w-0">
                      <h3 className="font-semibold text-foreground">{l.products?.name || "Product"}</h3>
                      <p className="text-xs text-muted-foreground">{l.markets?.name || "Market"}</p>
                      </div>
                    </div>
                    <div className="flex items-start gap-2">
                      <div className="flex flex-col items-end gap-1">
                        <Badge variant={l.status === "active" ? "default" : "secondary"} className="capitalize text-xs">{l.status}</Badge>
                        {l.closed && <Badge variant="destructive" className="text-[10px]">Closed</Badge>}
                      </div>
                      <Button type="button" variant="ghost" size="icon" className="h-8 w-8 text-destructive"
                        aria-label={`Remove ${l.products?.name || "product"} from your shop`}
                        onClick={() => setListingToDelete(l)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                  {(l.variations || []).length > 0 ? (
                    <div className="mt-2 space-y-1">
                      {(l.variations || []).map((variation: any) => (
                        <div key={variation.id} className="flex justify-between gap-2 text-sm">
                          <span className="text-muted-foreground">{variation.option_title || `${variation.quantity} ${variation.unit}`}</span>
                          <span className="shrink-0 font-medium text-foreground">{Number(variation.price).toLocaleString()} RWF</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-2 text-sm font-medium text-muted-foreground">Price not set</p>
                  )}
                  {l.products?.allow_amount_request && (
                    <p className="text-xs text-primary mt-1">
                      💰 Buy by amount{(l.products?.min_request_amount || l.products?.max_request_amount)
                        ? ` (${l.products?.min_request_amount?.toLocaleString() || 0}–${l.products?.max_request_amount?.toLocaleString() || "∞"} RWF)`
                        : ""}
                    </p>
                  )}
                  <p className="text-[11px] text-muted-foreground mt-1">Your earning price (commission not included)</p>
                  <div className="mt-3 flex items-center justify-between rounded-lg border bg-muted/30 px-3 py-2">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-foreground">Open for orders</p>
                      <p className="text-[10px] text-muted-foreground">Turn off to stop buyers adding this to cart</p>
                    </div>
                    <Switch
                      checked={!l.closed}
                      onCheckedChange={async (open) => {
                        const { error } = await supabase.from("product_market_listings")
                          .update({ closed: !open } as any).eq("id", l.id);
                        if (error) { toast.error("Could not update"); return; }
                        toast.success(open ? "Listing opened" : "Listing closed");
                        fetchData();
                      }}
                    />
                  </div>
                  <div className="mt-2 flex items-center justify-between rounded-lg border bg-muted/30 px-3 py-2">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-foreground">Visible in the shop</p>
                      <p className="text-[10px] text-muted-foreground">Turn off to hide this product from buyers entirely</p>
                    </div>
                    <Switch
                      checked={l.status !== "hidden"}
                      onCheckedChange={async (visible) => {
                        const { error } = await supabase.from("product_market_listings")
                          .update({ status: visible ? "active" : "hidden" } as any).eq("id", l.id);
                        if (error) { toast.error("Could not update"); return; }
                        toast.success(visible ? "Listing visible" : "Listing hidden");
                        fetchData();
                      }}
                    />
                  </div>
                  <Button size="sm" variant="outline" className="mt-2 w-full" onClick={async () => {
                    const { data: vars, error: varsError } = await supabase.from("product_variations").select("*").eq("listing_id", l.id);
                    if (varsError) { toast.error("Could not load this listing's price options"); return; }
                    setEditListing({ ...l, variations: vars || [] });
                    setEditPrices(Object.fromEntries((vars || []).map((v: any) => [v.id, String(v.price ?? "")])));
                    setEditNewPrice("");
                    setEditNewUnit("piece");
                    setEditNewQuantity("1");
                    setEditListingImage(l.seller_image_url ? { url: l.seller_image_url, public_id: l.seller_image_public_id || null } : null);
                    setEditVarImages(Object.fromEntries((vars || []).map((v: any) => [v.id, v.option_image ? { url: v.option_image, public_id: v.option_image_public_id || null } : null])));
                    setEditStatus(l.status);
                    setEditAllowAmount(l.products?.allow_amount_request || false);
                    setEditMinAmount(l.products?.min_request_amount?.toString() || "");
                    setEditMaxAmount(l.products?.max_request_amount?.toString() || "");
                    setEditClosed(!!l.closed);
                    setEditClosedNote(l.closed_note || "");
                  }}>
                    <Edit className="h-3 w-3 mr-1" /> Edit Price & Status
                  </Button>
                </div>
                );
              })}
              {listings.length === 0 && (
                <p className="text-muted-foreground col-span-full text-center py-8">No product listings yet</p>
              )}
            </div>
          </div>
        )}
        {tab === "catalog" && user && (
          <div>
            <div className="mb-4 hidden md:block">
              <h3 className="font-semibold text-foreground">All products in the system</h3>
              <p className="text-xs text-muted-foreground">
                Add any product to your shop, set your own price options, and suggest products that go well with it.
              </p>
            </div>
            <SellerCatalog sellerId={user.id} onChanged={fetchData} />
          </div>
        )}
        {tab === "transactions" && user && <TransactionsReport viewerRole="seller" sellerId={user.id} />}
        {tab === "analytics" && (
          <EarningsChart
            orders={orders}
            earningsField="total"
            earningsLabel="Revenue"
            secondaryField="platform_fee"
            secondaryLabel="Platform Fee"
          />
        )}
      </main>

      {/* Seller mobile navigation */}
      <nav aria-label="Seller navigation" className="fixed inset-x-3 bottom-3 z-40 md:hidden">
        <div className="flex items-center justify-around gap-0.5 rounded-2xl border border-border/70 bg-background/95 px-1.5 pb-[max(6px,env(safe-area-inset-bottom))] pt-2 shadow-lift backdrop-blur-xl">
          {sellerTabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => selectTab(t.key)}
                aria-current={active ? "page" : undefined}
                className={`relative flex min-w-0 flex-1 flex-col items-center gap-1 rounded-xl px-0.5 py-1.5 text-[9px] font-semibold leading-none transition-colors ${
                  active ? "bg-accent text-primary" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <span className="relative">
                  <Icon className={`h-[18px] w-[18px] ${active ? "text-primary" : ""}`} aria-hidden="true" />
                  {t.key === "orders" && stats.ordersToday > 0 && (
                    <span className="absolute -right-2.5 -top-1.5 grid h-4 min-w-[1rem] place-items-center rounded-full bg-primary px-1 text-[8px] font-bold text-primary-foreground ring-2 ring-background">
                      {stats.ordersToday}
                    </span>
                  )}
                </span>
                <span className="max-w-full whitespace-nowrap">{"shortLabel" in t && t.shortLabel ? t.shortLabel : t.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <div className="hidden md:block">
        <Footer />
      </div>

      {/* Order Detail */}
      <Dialog open={!!detailOrder} onOpenChange={() => setDetailOrder(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Order #{detailOrder?.id.slice(0, 8)}</DialogTitle>
            <DialogDescription>Buyer: {detailOrder?.buyer_name}</DialogDescription>
          </DialogHeader>
          {detailOrder && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2 text-sm">
                <div><span className="text-muted-foreground">Buyer:</span> <span className="font-bold ml-1">{detailOrder.buyer_name}</span></div>
                <div><span className="text-muted-foreground">Status:</span> <span className={`ml-1 rounded-full px-2 py-0.5 text-xs font-medium ${statusColors[detailOrder.status]}`}>{statusLabels[detailOrder.status]}</span></div>
                <div><span className="text-muted-foreground">Date:</span> <span className="ml-1">{new Date(detailOrder.created_at).toLocaleDateString()}</span></div>
                <div><span className="text-muted-foreground">Order Total:</span> <span className="font-bold ml-1">{detailOrder.total?.toLocaleString()} RWF</span></div>
              </div>
              <h4 className="font-semibold text-foreground">Your Products in This Order</h4>
              <div className="space-y-2 max-h-[250px] overflow-y-auto">
                {detailOrder.cart_snapshot.map((item: any, i: number) => (
                  <div key={i} className="rounded-lg border p-3">
                    <div className="flex justify-between items-start">
                      <div>
                        <p className="font-medium text-foreground">{item.product_name}</p>
                        <p className="text-xs text-muted-foreground">Qty: {item.quantity} × {item.unit_price?.toLocaleString()} RWF / {item.unit_quantity || 1} {item.unit}</p>
                        <CartNoteDisplay note={item.note} />
                      </div>
                      <span className="font-semibold text-foreground">{((item.quantity || 1) * (item.unit_price || 0)).toLocaleString()} RWF</span>
                    </div>
                  </div>
                ))}
              </div>
              <div className="rounded-lg bg-muted/50 p-3 text-sm text-muted-foreground">
                <p>You are only seeing products that belong to you in this order.</p>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDetailOrder(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Listing Dialog */}
      <Dialog open={!!editListing} onOpenChange={() => setEditListing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Listing</DialogTitle>
            <DialogDescription>{editListing?.products?.name} in {editListing?.markets?.name}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 max-h-[70vh] overflow-y-auto pr-1">
            <div>
              <Label>My product photo</Label>
              <div className="mt-1">
                <SellerImageUpload value={editListingImage} fallbackUrl={editListing?.products?.image_url} onChange={setEditListingImage} />
              </div>
            </div>
            {(editListing?.variations || []).length > 0 && (
              <div className="space-y-2">
                <Label>Option photos</Label>
                {editListing.variations.map((v: any) => (
                  <div key={v.id} className="rounded-md border p-2">
                    <Label className="mb-1 block text-xs font-medium">{v.option_title || `${v.quantity} ${v.unit}`} photo</Label>
                    <SellerImageUpload compact value={editVarImages[v.id] ?? null}
                      fallbackUrl={editListingImage?.url || editListing?.products?.image_url}
                      hint="Optional — upload or paste a link."
                      onChange={(img) => setEditVarImages((m) => ({ ...m, [v.id]: img }))} />
                  </div>
                ))}
              </div>
            )}
            {editListing && !(editListing.variations || []).length && (
              <div className="space-y-3 rounded-lg border bg-muted/30 p-3">
                <div>
                  <Label>Add a price option (RWF)</Label>
                  <Input type="number" min={1} step={1} value={editNewPrice}
                    onChange={e => setEditNewPrice(e.target.value)} className="mt-1"
                    placeholder="Enter your price" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Quantity</Label>
                    <Input type="number" min={0.01} step="any" value={editNewQuantity}
                      onChange={e => setEditNewQuantity(e.target.value)} className="mt-1" />
                  </div>
                  <div>
                    <Label>Unit</Label>
                    <Select value={editNewUnit} onValueChange={setEditNewUnit}>
                      <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {["piece", "kg", "g", "pack", "bunch", "tray", "liter", "ml", "bag"].map(unit => (
                          <SelectItem key={unit} value={unit}>{unit}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <p className="text-[11px] text-muted-foreground">Leave the price empty to keep this listing without price options.</p>
              </div>
            )}
            {(editListing?.variations || []).length > 0 && (
              <div className="space-y-3">
                <Label>Price options (RWF)</Label>
                {editListing.variations.map((v: any) => (
                  <div key={v.id} className="flex items-end gap-2">
                    <div className="min-w-0 flex-1">
                      <Label htmlFor={`seller-price-${v.id}`} className="text-xs text-muted-foreground">
                        {v.option_title || `${v.quantity} ${v.unit}`}
                      </Label>
                      <Input id={`seller-price-${v.id}`} type="number" min={1} step={1}
                        value={editPrices[v.id] ?? ""}
                        onChange={e => setEditPrices(prices => ({ ...prices, [v.id]: e.target.value }))}
                        className="mt-1" />
                    </div>
                    <Button type="button" variant="outline" size="icon" aria-label={`Remove ${v.option_title || `${v.quantity} ${v.unit}`} price option`}
                      onClick={() => setVariationToDelete(v)}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
            <div>
              <Label>Status</Label>
              <Select value={editStatus} onValueChange={setEditStatus}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="sold_out">Sold Out</SelectItem>
                  <SelectItem value="expired">Expired</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="rounded-lg border bg-muted/30 p-3">
              <div className="flex items-center justify-between">
                <div>
                  <Label>Close this listing</Label>
                  <p className="text-[11px] text-muted-foreground">Buyers cannot add it to cart even when the market is open.</p>
                </div>
                <Switch checked={editClosed} onCheckedChange={setEditClosed} />
              </div>
              {editClosed && (
                <Input value={editClosedNote} onChange={e => setEditClosedNote(e.target.value)} maxLength={140}
                  placeholder="Reason shown to buyers (optional)" className="mt-2" />
              )}
            </div>
            <div className="flex items-center justify-between">
              <Label>Allow Buy by Amount (e.g. "200 RWF worth")</Label>
              <Switch checked={editAllowAmount} onCheckedChange={setEditAllowAmount} />
            </div>
            {editAllowAmount && (
              <div className="grid grid-cols-2 gap-3 rounded-lg border bg-muted/30 p-3">
                <div>
                  <Label className="text-xs">Min amount (RWF)</Label>
                  <Input type="number" min={0} value={editMinAmount}
                    onChange={e => setEditMinAmount(e.target.value)} placeholder="e.g. 500" className="mt-1" />
                </div>
                <div>
                  <Label className="text-xs">Max amount (RWF)</Label>
                  <Input type="number" min={0} value={editMaxAmount}
                    onChange={e => setEditMaxAmount(e.target.value)} placeholder="e.g. 50000" className="mt-1" />
                </div>
                <p className="col-span-2 text-[11px] text-muted-foreground">
                  Buyers will only be able to request amounts in this range. Leave blank for no limit.
                </p>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditListing(null)}>Cancel</Button>
            <Button onClick={handleUpdateListing}><Save className="mr-2 h-4 w-4" /> Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!variationToDelete} onOpenChange={(open) => !open && !deletingVariation && setVariationToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove this price option?</AlertDialogTitle>
            <AlertDialogDescription>
              {variationToDelete?.option_title || `${variationToDelete?.quantity} ${variationToDelete?.unit}`} will no longer be available to customers. Existing order records are preserved.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletingVariation}>Cancel</AlertDialogCancel>
            <AlertDialogAction disabled={deletingVariation} onClick={(event) => {
              event.preventDefault();
              void handleDeleteVariation();
            }}>
              {deletingVariation ? "Removing…" : "Remove option"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!listingToDelete} onOpenChange={(open) => !open && !deletingListing && setListingToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove this product from your shop?</AlertDialogTitle>
            <AlertDialogDescription>
              {listingToDelete?.products?.name || "This product"} and its price options will no longer appear in your shop. Existing order records are preserved.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletingListing}>Cancel</AlertDialogCancel>
            <AlertDialogAction disabled={deletingListing} onClick={(event) => {
              event.preventDefault();
              void handleDeleteListing();
            }}>
              {deletingListing ? "Removing…" : "Remove product"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default SellerDashboard;
