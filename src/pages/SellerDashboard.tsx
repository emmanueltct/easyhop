import { useState, useEffect } from "react";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { Store, Package, DollarSign, Truck, Eye, Search, ChevronLeft, ChevronRight, Plus, Edit, Save, X } from "lucide-react";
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
import { motion } from "framer-motion";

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
  pending_payment: "Pending Payment", payment_confirmed: "Payment Confirmed",
  assigned_to_agent: "Assigned to Agent", shopping: "Agent Shopping",
  packed: "Packed", in_delivery: "In Delivery", delivered: "Delivered", cancelled: "Cancelled",
};

const SellerDashboard = () => {
  const { user } = useAuth();
  const [tab, setTab] = useState<"orders" | "products" | "drivers">("orders");
  const [orders, setOrders] = useState<any[]>([]);
  const [listings, setListings] = useState<any[]>([]);
  const [drivers, setDrivers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({ products: 0, ordersToday: 0, revenue: 0, deliveries: 0 });

  // Driver assignment
  const [driverDialog, setDriverDialog] = useState<any>(null);
  const [driverForm, setDriverForm] = useState({ name: "", phone: "", plate: "", driver_id: "" });
  const [existingDrivers, setExistingDrivers] = useState<any[]>([]);
  const [useExisting, setUseExisting] = useState(false);

  // Product editing
  const [editListing, setEditListing] = useState<any>(null);
  const [editPrice, setEditPrice] = useState("");
  const [editStatus, setEditStatus] = useState("");

  const [detailOrder, setDetailOrder] = useState<any>(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 10;

  const fetchData = async () => {
    if (!user) return;
    setLoading(true);

    const [{ data: myListings }, { data: ordersData }, { data: driversData }, { data: profiles }] = await Promise.all([
      supabase.from("product_market_listings").select("*, products(name, image_url), markets(name)").eq("seller_id", user.id),
      supabase.from("orders").select("*").order("created_at", { ascending: false }),
      supabase.from("drivers").select("*"),
      supabase.from("profiles").select("user_id, full_name, email"),
    ]);

    setListings(myListings || []);
    setDrivers(driversData || []);
    setExistingDrivers(driversData || []);

    // Filter orders from seller's markets
    const myMarketIds = (myListings || []).map((l: any) => l.market_id?.toString());
    const sellerOrders = (ordersData || []).filter((o: any) => myMarketIds.includes(o.market_id?.toString()));
    
    const enrichedOrders = sellerOrders.map((o: any) => {
      const profile = profiles?.find((p: any) => p.user_id === o.user_id);
      return { ...o, cart_snapshot: Array.isArray(o.cart_snapshot) ? o.cart_snapshot : [], buyer_name: profile?.full_name || "Unknown" };
    });
    setOrders(enrichedOrders);

    const today = new Date().toISOString().split("T")[0];
    const todayOrders = enrichedOrders.filter(o => o.created_at.startsWith(today));
    setStats({
      products: myListings?.length || 0,
      ordersToday: todayOrders.length,
      revenue: enrichedOrders.filter(o => o.status === "delivered").reduce((s: number, o: any) => s + (o.total || 0), 0),
      deliveries: enrichedOrders.filter(o => o.status === "in_delivery").length,
    });
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, [user]);

  const handleAssignDriver = async () => {
    if (!driverDialog) return;
    let driverId = "";

    if (useExisting && driverForm.driver_id) {
      driverId = driverForm.driver_id;
    } else if (!useExisting) {
      if (!driverForm.name.trim() || !driverForm.phone.trim() || !driverForm.plate.trim()) {
        toast.error("Please fill all driver details"); return;
      }
      const { data, error } = await supabase.from("drivers").insert({
        name: driverForm.name.trim(), phone: driverForm.phone.trim(),
        vehicle_plate: driverForm.plate.trim(), registered_by: user!.id,
      }).select().single();
      if (error || !data) { toast.error("Failed to register driver"); return; }
      driverId = data.id;
    } else {
      toast.error("Please select or register a driver"); return;
    }

    const { error } = await supabase.from("orders").update({ 
      driver_id: driverId, status: "in_delivery" 
    }).eq("id", driverDialog.id);
    if (error) { toast.error("Failed to assign driver"); return; }

    await supabase.from("notifications").insert({
      user_id: driverDialog.user_id, title: "Order In Delivery",
      message: `Your order #${driverDialog.id.slice(0, 8)} is now being delivered.`,
    });

    toast.success("Driver assigned, order is in delivery");
    setDriverDialog(null);
    setDriverForm({ name: "", phone: "", plate: "", driver_id: "" });
    fetchData();
  };

  const handleUpdateListing = async () => {
    if (!editListing) return;
    const updates: any = {};
    if (editStatus) updates.status = editStatus;
    
    const { error } = await supabase.from("product_market_listings").update(updates).eq("id", editListing.id);
    if (error) { toast.error("Failed to update"); return; }

    if (editPrice && editListing.variations?.[0]) {
      await supabase.from("product_variations").update({ price: Number(editPrice) }).eq("id", editListing.variations[0].id);
    }

    toast.success("Product listing updated");
    setEditListing(null);
    fetchData();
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

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Header />
      <main className="container flex-1 py-8">
        <div className="mb-8 flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-secondary/30">
            <Store className="h-6 w-6 text-secondary-foreground" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-foreground">Seller Dashboard</h1>
            <p className="text-sm text-muted-foreground">Manage your products, orders & deliveries</p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 mb-8">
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

        <div className="flex gap-2 mb-6 border-b pb-2">
          {(["orders", "products", "drivers"] as const).map(t => (
            <Button key={t} variant={tab === t ? "default" : "ghost"} onClick={() => setTab(t)} className="rounded-xl capitalize">
              {t}
            </Button>
          ))}
        </div>

        {tab === "orders" && (
          <div>
            <div className="mb-4 flex flex-wrap gap-3 items-center">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} placeholder="Search orders..." className="pl-10" />
              </div>
            </div>
            <div className="overflow-x-auto rounded-xl border">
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
                        <div className="flex items-center justify-end gap-1">
                          <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setDetailOrder(o)}>
                            <Eye className="h-4 w-4" />
                          </Button>
                          {o.status === "packed" && !o.driver_id && (
                            <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => { setDriverDialog(o); setDriverForm({ name: "", phone: "", plate: "", driver_id: "" }); setUseExisting(false); }}>
                              <Truck className="h-3 w-3 mr-1" /> Assign Driver
                            </Button>
                          )}
                        </div>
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
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {listings.map(l => (
                <div key={l.id} className="rounded-xl border bg-card p-5 shadow-sm">
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="font-semibold text-foreground">{l.products?.name || "Product"}</h3>
                      <p className="text-xs text-muted-foreground">{l.markets?.name || "Market"}</p>
                    </div>
                    <Badge variant={l.status === "active" ? "default" : "secondary"} className="capitalize text-xs">{l.status}</Badge>
                  </div>
                  <Button size="sm" variant="outline" className="mt-3 w-full" onClick={async () => {
                    const { data: vars } = await supabase.from("product_variations").select("*").eq("listing_id", l.id);
                    setEditListing({ ...l, variations: vars || [] });
                    setEditPrice(vars?.[0]?.price?.toString() || "");
                    setEditStatus(l.status);
                  }}>
                    <Edit className="h-3 w-3 mr-1" /> Edit Price & Status
                  </Button>
                </div>
              ))}
              {listings.length === 0 && (
                <p className="text-muted-foreground col-span-full text-center py-8">No product listings yet</p>
              )}
            </div>
          </div>
        )}

        {tab === "drivers" && (
          <div>
            <div className="overflow-x-auto rounded-xl border">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/50">
                    <th className="px-4 py-3 text-left font-semibold text-foreground">Name</th>
                    <th className="px-4 py-3 text-left font-semibold text-foreground">Phone</th>
                    <th className="px-4 py-3 text-left font-semibold text-foreground">Vehicle Plate</th>
                    <th className="px-4 py-3 text-left font-semibold text-foreground">Registered</th>
                  </tr>
                </thead>
                <tbody>
                  {drivers.map(d => (
                    <tr key={d.id} className="border-b hover:bg-muted/30">
                      <td className="px-4 py-3 text-foreground">{d.name}</td>
                      <td className="px-4 py-3 text-muted-foreground">{d.phone}</td>
                      <td className="px-4 py-3 font-mono text-foreground">{d.vehicle_plate}</td>
                      <td className="px-4 py-3 text-muted-foreground">{new Date(d.created_at).toLocaleDateString()}</td>
                    </tr>
                  ))}
                  {drivers.length === 0 && (
                    <tr><td colSpan={4} className="px-4 py-8 text-center text-muted-foreground">No drivers registered yet</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>
      <Footer />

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
                <div><span className="text-muted-foreground">Total:</span> <span className="font-bold ml-1">{detailOrder.total?.toLocaleString()} RWF</span></div>
                <div><span className="text-muted-foreground">Status:</span> <span className={`ml-1 rounded-full px-2 py-0.5 text-xs font-medium ${statusColors[detailOrder.status]}`}>{statusLabels[detailOrder.status]}</span></div>
              </div>
              <h4 className="font-semibold text-foreground">Products in Cart</h4>
              <div className="space-y-2 max-h-[250px] overflow-y-auto">
                {detailOrder.cart_snapshot.map((item: any, i: number) => (
                  <div key={i} className="flex justify-between rounded-lg border p-3">
                    <div>
                      <p className="font-medium text-foreground">{item.product_name}</p>
                      <p className="text-xs text-muted-foreground">{item.quantity} × {item.unit_price?.toLocaleString()} RWF</p>
                    </div>
                    <span className="font-semibold">{((item.quantity || 1) * (item.unit_price || 0)).toLocaleString()} RWF</span>
                  </div>
                ))}
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDetailOrder(null)}>Close</Button>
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
                  <Input value={driverForm.phone} onChange={e => setDriverForm(f => ({ ...f, phone: e.target.value }))} className="mt-1" />
                </div>
                <div>
                  <Label>Vehicle Plate</Label>
                  <Input value={driverForm.plate} onChange={e => setDriverForm(f => ({ ...f, plate: e.target.value }))} className="mt-1" />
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

      {/* Edit Listing Dialog */}
      <Dialog open={!!editListing} onOpenChange={() => setEditListing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Listing</DialogTitle>
            <DialogDescription>{editListing?.products?.name} in {editListing?.markets?.name}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {editListing?.variations?.[0] && (
              <div>
                <Label>Price (RWF)</Label>
                <Input type="number" value={editPrice} onChange={e => setEditPrice(e.target.value)} className="mt-1" />
                <p className="text-xs text-muted-foreground mt-1">
                  Current: {editListing.variations[0].quantity} {editListing.variations[0].unit}
                </p>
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
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditListing(null)}>Cancel</Button>
            <Button onClick={handleUpdateListing}><Save className="mr-2 h-4 w-4" /> Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default SellerDashboard;
