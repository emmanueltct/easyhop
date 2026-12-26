import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Plus, Pencil, Trash2, Search, Package, X } from "lucide-react";
import { motion } from "framer-motion";

interface Category { id: string; name: string; icon: string; }
interface Market { id: string; name: string; }
interface Variation { id?: string; unit: string; quantity: number; price: number; option_title?: string; option_description?: string; option_image?: string; }
interface Listing { id?: string; market_id: string; seller_id: string; status: string; variations: Variation[]; market_name?: string; seller_name?: string; }
interface Product {
  id: string; name: string; description: string; category_id: string | null;
  image_url: string | null; created_by: string; allow_amount_request: boolean;
  min_request_amount: number | null; max_request_amount: number | null;
  created_at: string; category_name?: string; listings: Listing[];
}

const UNITS = ["kg", "g", "piece", "pack", "bunch", "tray", "liter", "ml", "bag"];

const AdminProductManagement = () => {
  const { user } = useAuth();
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [markets, setMarkets] = useState<Market[]>([]);
  const [sellers, setSellers] = useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filterCategory, setFilterCategory] = useState("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [deleteModal, setDeleteModal] = useState<Product | null>(null);
  const [deleteReason, setDeleteReason] = useState("");
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  // Form state
  const [form, setForm] = useState({ name: "", description: "", category_id: "", image_url: "", allow_amount_request: false, min_request_amount: "" as string, max_request_amount: "" as string });
  const [listings, setListings] = useState<Listing[]>([]);

  const fetchAll = async () => {
    setLoading(true);
    const [{ data: cats }, { data: mkts }, { data: prods }, { data: sellerProfiles }] = await Promise.all([
      supabase.from("categories").select("*").order("name"),
      supabase.from("markets").select("id, name").order("name"),
      supabase.from("products").select("*").order("created_at", { ascending: false }),
      supabase.from("user_roles").select("user_id, role").eq("role", "seller"),
    ]);

    setCategories((cats as Category[]) || []);
    setMarkets((mkts as Market[]) || []);

    // Get seller names
    const sellerIds = (sellerProfiles || []).map((s: any) => s.user_id);
    let sellerMap: Record<string, string> = {};
    if (sellerIds.length > 0) {
      const { data: profiles } = await supabase.from("profiles").select("user_id, full_name").in("user_id", sellerIds);
      (profiles || []).forEach((p: any) => { sellerMap[p.user_id] = p.full_name || "Unknown"; });
    }
    setSellers(sellerIds.map((id: string) => ({ id, name: sellerMap[id] || "Unknown" })));

    // Batch fetch: all listings, all variations, all active discounts in 3 queries
    const productIds = (prods || []).map((p: any) => p.id);
    let allListings: any[] = [];
    if (productIds.length > 0) {
      const { data: ls } = await supabase.from("product_market_listings").select("*").in("product_id", productIds);
      allListings = ls || [];
    }
    const listingIds = allListings.map((l: any) => l.id);
    let allVars: any[] = [];
    let allDiscounts: any[] = [];
    if (listingIds.length > 0) {
      const [{ data: vs }, { data: ds }] = await Promise.all([
        supabase.from("product_variations").select("*").in("listing_id", listingIds),
        supabase.from("product_discounts").select("*").in("listing_id", listingIds).eq("active", true),
      ]);
      allVars = vs || [];
      allDiscounts = ds || [];
    }

    const varsByListing: Record<string, any[]> = {};
    allVars.forEach((v: any) => { (varsByListing[v.listing_id] ||= []).push(v); });
    const discountByListing: Record<string, any> = {};
    allDiscounts.forEach((d: any) => { if (!discountByListing[d.listing_id]) discountByListing[d.listing_id] = d; });
    const listingsByProduct: Record<string, any[]> = {};
    allListings.forEach((l: any) => { (listingsByProduct[l.product_id] ||= []).push(l); });
    const marketMap = new Map(((mkts as Market[]) || []).map(m => [m.id, m.name]));
    const catMap = new Map(((cats as Category[]) || []).map(c => [c.id, c.name]));

    const productList: Product[] = ((prods || []) as any[]).map((prod: any) => {
      const pListings = (listingsByProduct[prod.id] || []).map((l: any) => ({
        ...l,
        variations: (varsByListing[l.id] || []) as Variation[],
        market_name: marketMap.get(l.market_id) || "Unknown",
        seller_name: sellerMap[l.seller_id] || "Unknown",
        discount: discountByListing[l.id] || null,
      }));
      return { ...prod, category_name: catMap.get(prod.category_id), listings: pListings };
    });
    setProducts(productList);
    setLoading(false);
  };


  useEffect(() => { fetchAll(); }, []);

  const addListing = () => {
    setListings(l => [...l, { market_id: "", seller_id: user!.id, status: "active", variations: [{ unit: "kg", quantity: 1, price: 0 }] }]);
  };

  const removeListing = (idx: number) => setListings(l => l.filter((_, i) => i !== idx));

  const updateListing = (idx: number, field: string, value: string) => {
    setListings(l => l.map((li, i) => i === idx ? { ...li, [field]: value } : li));
  };

  const addVariation = (listingIdx: number) => {
    setListings(l => l.map((li, i) => i === listingIdx ? { ...li, variations: [...li.variations, { unit: "kg", quantity: 1, price: 0 }] } : li));
  };

  const removeVariation = (listingIdx: number, varIdx: number) => {
    setListings(l => l.map((li, i) => i === listingIdx ? { ...li, variations: li.variations.filter((_, vi) => vi !== varIdx) } : li));
  };

  const updateVariation = (listingIdx: number, varIdx: number, field: string, value: string | number) => {
    setListings(l => l.map((li, i) => i === listingIdx ? {
      ...li, variations: li.variations.map((v, vi) => vi === varIdx ? { ...v, [field]: value } : v)
    } : li));
  };

  const handleSave = async () => {
    if (!form.name.trim()) { toast.error("Product name is required"); return; }
    if (!form.category_id) { toast.error("Category is required"); return; }

    let productId: string;

    const minAmt = form.allow_amount_request && form.min_request_amount !== "" ? Number(form.min_request_amount) : null;
    const maxAmt = form.allow_amount_request && form.max_request_amount !== "" ? Number(form.max_request_amount) : null;
    if (form.allow_amount_request && minAmt != null && maxAmt != null && minAmt > maxAmt) {
      toast.error("Minimum amount cannot exceed maximum"); return;
    }

    if (editingProduct) {
      const { error } = await supabase.from("products").update({
        name: form.name, description: form.description, category_id: form.category_id,
        image_url: form.image_url || null, allow_amount_request: form.allow_amount_request,
        min_request_amount: minAmt, max_request_amount: maxAmt,
      }).eq("id", editingProduct.id);
      if (error) { toast.error(error.message); return; }
      productId = editingProduct.id;

      // Delete existing listings and variations, re-create
      await supabase.from("product_market_listings").delete().eq("product_id", productId);
    } else {
      const { data, error } = await supabase.from("products").insert({
        name: form.name, description: form.description, category_id: form.category_id,
        image_url: form.image_url || null, created_by: user!.id, allow_amount_request: form.allow_amount_request,
        min_request_amount: minAmt, max_request_amount: maxAmt,
      }).select().single();
      if (error || !data) { toast.error(error?.message || "Failed to create product"); return; }
      productId = data.id;
    }

    // Insert listings and variations
    for (const listing of listings) {
      if (!listing.market_id) continue;
      const { data: listingData, error: lErr } = await supabase.from("product_market_listings").insert({
        product_id: productId, market_id: listing.market_id, seller_id: listing.seller_id, status: listing.status,
      }).select().single();
      if (lErr || !listingData) continue;

      for (const v of listing.variations) {
        if (v.price <= 0) continue;
        await supabase.from("product_variations").insert({
          listing_id: listingData.id, unit: v.unit, quantity: v.quantity, price: v.price,
          option_title: v.option_title?.trim() || null,
          option_description: v.option_description?.trim() || null,
          option_image: v.option_image?.trim() || null,
        });
      }
    }

    await supabase.from("admin_activity_logs").insert({
      admin_id: user!.id, action: editingProduct ? "product_update" : "product_create",
      details: { product_id: productId, name: form.name },
    });

    toast.success(editingProduct ? "Product updated" : "Product created");
    setModalOpen(false);
    setEditingProduct(null);
    fetchAll();
  };

  const handleDelete = async () => {
    if (!deleteModal || !deleteReason.trim()) { toast.error("Reason is required"); return; }
    await supabase.from("products").delete().eq("id", deleteModal.id);
    await supabase.from("admin_activity_logs").insert({
      admin_id: user!.id, action: "product_delete", reason: deleteReason,
      details: { product_id: deleteModal.id, name: deleteModal.name },
    });
    toast.success("Product deleted");
    setDeleteModal(null);
    setDeleteReason("");
    fetchAll();
  };

  const openEdit = (p: Product) => {
    setEditingProduct(p);
    setForm({ name: p.name, description: p.description, category_id: p.category_id || "", image_url: p.image_url || "", allow_amount_request: p.allow_amount_request, min_request_amount: p.min_request_amount?.toString() || "", max_request_amount: p.max_request_amount?.toString() || "" });
    setListings(p.listings.map(l => ({
      id: l.id, market_id: l.market_id, seller_id: l.seller_id, status: l.status,
      variations: l.variations.map(v => ({
        id: v.id, unit: v.unit, quantity: v.quantity, price: v.price,
        option_title: (v as any).option_title || "",
        option_description: (v as any).option_description || "",
        option_image: (v as any).option_image || "",
      })),
    })));
    setModalOpen(true);
  };

  const openCreate = () => {
    setEditingProduct(null);
    setForm({ name: "", description: "", category_id: "", image_url: "", allow_amount_request: false, min_request_amount: "", max_request_amount: "" });
    setListings([]);
    setModalOpen(true);
  };

  const filtered = products.filter(p => {
    if (filterCategory !== "all" && p.category_id !== filterCategory) return false;
    if (search && !p.name.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  return (
    <div>
      <div className="flex flex-col sm:flex-row gap-3 mb-4 items-start sm:items-center justify-between">
        <div className="flex gap-2 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Search products..." value={search} onChange={e => setSearch(e.target.value)} className="pl-9" />
          </div>
          <Select value={filterCategory} onValueChange={setFilterCategory}>
            <SelectTrigger className="w-[160px]"><SelectValue placeholder="Category" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Categories</SelectItem>
              {categories.map(c => <SelectItem key={c.id} value={c.id}>{c.icon} {c.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <Button onClick={openCreate} className="rounded-xl"><Plus className="mr-2 h-4 w-4" /> Add Product</Button>
      </div>

      <div className="rounded-xl border overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Product</TableHead>
              <TableHead>Category</TableHead>
              <TableHead>Markets</TableHead>
              <TableHead>Amount Request</TableHead>
              <TableHead>Created</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow><TableCell colSpan={6} className="text-center py-8">Loading...</TableCell></TableRow>
            ) : filtered.length === 0 ? (
              <TableRow><TableCell colSpan={6} className="text-center py-8 text-muted-foreground">No products found</TableCell></TableRow>
            ) : filtered.map((p, i) => (
              <motion.tr key={p.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.03 }} className="border-b transition-colors hover:bg-muted/50">
                <TableCell>
                  <div className="flex items-center gap-2">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
                      <Package className="h-4 w-4 text-primary" />
                    </div>
                    <div>
                      <p className="font-medium text-foreground">{p.name}</p>
                      <p className="text-xs text-muted-foreground line-clamp-1">{p.description}</p>
                    </div>
                  </div>
                </TableCell>
                <TableCell><Badge variant="secondary">{p.category_name || "—"}</Badge></TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1">
                    {p.listings.map(l => {
                      const hasDiscount = (l as any).discount;
                      return (
                        <div key={l.id} className="text-xs">
                          <Badge variant={l.status === "active" ? "default" : "outline"} className="text-xs">
                            {l.market_name}
                          </Badge>
                          {l.variations?.[0] && (
                            <span className="ml-1 text-muted-foreground">
                              {hasDiscount ? (
                                <>
                                  <span className="line-through text-muted-foreground">{l.variations[0].price.toLocaleString()}</span>
                                  <span className="ml-1 font-semibold text-primary">
                                    {hasDiscount.discount_type === "percentage"
                                      ? Math.round(l.variations[0].price * (1 - hasDiscount.discount_value / 100)).toLocaleString()
                                      : Math.max(0, l.variations[0].price - hasDiscount.discount_value).toLocaleString()
                                    } RWF
                                  </span>
                                  <span className="ml-1 text-primary text-[10px]">
                                    (-{hasDiscount.discount_value}{hasDiscount.discount_type === "percentage" ? "%" : " RWF"})
                                  </span>
                                </>
                              ) : (
                                <span>{l.variations[0].price.toLocaleString()} RWF</span>
                              )}
                            </span>
                          )}
                        </div>
                      );
                    })}
                    {p.listings.length === 0 && <span className="text-xs text-muted-foreground">No listings</span>}
                  </div>
                </TableCell>
                <TableCell>{p.allow_amount_request ? <Badge className="bg-primary/10 text-primary">Yes</Badge> : "No"}</TableCell>
                <TableCell className="text-xs text-muted-foreground">{new Date(p.created_at).toLocaleDateString()}</TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-1">
                    <Button size="sm" variant="ghost" onClick={() => openEdit(p)}><Pencil className="h-4 w-4" /></Button>
                    <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setDeleteModal(p)}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                </TableCell>
              </motion.tr>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Create/Edit Modal */}
      <Dialog open={modalOpen} onOpenChange={(open) => { if (!open) { setModalOpen(false); setEditingProduct(null); } }}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingProduct ? "Edit Product" : "Add New Product"}</DialogTitle>
            <DialogDescription className="sr-only">Enter the product name, description, category, and listing details.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2 sm:col-span-1">
                <label className="text-sm font-medium text-foreground">Name *</label>
                <Input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
              </div>
              <div className="col-span-2 sm:col-span-1">
                <label className="text-sm font-medium text-foreground">Category *</label>
                <Select value={form.category_id} onValueChange={v => setForm(f => ({ ...f, category_id: v }))}>
                  <SelectTrigger><SelectValue placeholder="Select category" /></SelectTrigger>
                  <SelectContent>
                    {categories.map(c => <SelectItem key={c.id} value={c.id}>{c.icon} {c.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <label className="text-sm font-medium text-foreground">Description</label>
              <Textarea value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} rows={2} />
            </div>
            <div>
              <label className="text-sm font-medium text-foreground">Image URL</label>
              <Input value={form.image_url} onChange={e => setForm(f => ({ ...f, image_url: e.target.value }))} placeholder="https://..." />
            </div>
            <div className="flex items-center gap-3">
              <Switch checked={form.allow_amount_request} onCheckedChange={v => setForm(f => ({ ...f, allow_amount_request: v }))} />
              <label className="text-sm font-medium text-foreground">Allow buyers to request by amount (e.g., "200 RWF worth")</label>
            </div>
            {form.allow_amount_request && (
              <div className="grid grid-cols-2 gap-3 rounded-lg border bg-muted/30 p-3">
                <div>
                  <label className="text-xs font-medium text-foreground">Minimum amount (RWF)</label>
                  <Input type="number" min={0} value={form.min_request_amount}
                    onChange={e => setForm(f => ({ ...f, min_request_amount: e.target.value }))}
                    placeholder="e.g. 500" />
                </div>
                <div>
                  <label className="text-xs font-medium text-foreground">Maximum amount (RWF)</label>
                  <Input type="number" min={0} value={form.max_request_amount}
                    onChange={e => setForm(f => ({ ...f, max_request_amount: e.target.value }))}
                    placeholder="e.g. 50000" />
                </div>
                <p className="col-span-2 text-xs text-muted-foreground">
                  Buyers can only request amounts in this range. Leave blank for no limit.
                </p>
              </div>
            )}

            {/* Market Listings */}
            <div className="border-t pt-4">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-foreground">Market Listings & Pricing</h3>
                <Button size="sm" variant="outline" onClick={addListing}><Plus className="mr-1 h-3 w-3" /> Add Market</Button>
              </div>
              {listings.map((listing, li) => (
                <div key={li} className="mb-4 rounded-lg border p-3 bg-muted/30">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex gap-2 flex-1">
                      <Select value={listing.market_id} onValueChange={v => updateListing(li, "market_id", v)}>
                        <SelectTrigger className="w-[180px]"><SelectValue placeholder="Select market" /></SelectTrigger>
                        <SelectContent>
                          {markets.map(m => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                      <Select value={listing.seller_id} onValueChange={v => updateListing(li, "seller_id", v)}>
                        <SelectTrigger className="w-[180px]"><SelectValue placeholder="Seller" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value={user!.id}>Me (Admin)</SelectItem>
                          {sellers.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                      <Select value={listing.status} onValueChange={v => updateListing(li, "status", v)}>
                        <SelectTrigger className="w-[120px]"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="active">Active</SelectItem>
                          <SelectItem value="sold_out">Sold Out</SelectItem>
                          <SelectItem value="expired">Expired</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <Button size="sm" variant="ghost" className="text-destructive" onClick={() => removeListing(li)}><X className="h-4 w-4" /></Button>
                  </div>
                  {/* Variations */}
                  <div className="space-y-3">
                    {listing.variations.map((v, vi) => (
                      <div key={vi} className="rounded-md border bg-background/60 p-2 space-y-2">
                        <div className="flex items-center gap-2">
                          <Select value={v.unit} onValueChange={val => updateVariation(li, vi, "unit", val)}>
                            <SelectTrigger className="w-[100px]"><SelectValue /></SelectTrigger>
                            <SelectContent>
                              {UNITS.map(u => <SelectItem key={u} value={u}>{u}</SelectItem>)}
                            </SelectContent>
                          </Select>
                          <Input type="number" step="any" placeholder="Qty" className="w-[80px]" value={v.quantity} onChange={e => updateVariation(li, vi, "quantity", parseFloat(e.target.value) || 0)} />
                          <Input type="number" placeholder="Price (RWF)" className="w-[120px]" value={v.price || ""} onChange={e => updateVariation(li, vi, "price", parseInt(e.target.value) || 0)} />
                          <Button size="sm" variant="ghost" className="text-destructive" onClick={() => removeVariation(li, vi)}><X className="h-3 w-3" /></Button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <Input
                            placeholder="Option title (optional, short)"
                            maxLength={60}
                            value={v.option_title || ""}
                            onChange={e => updateVariation(li, vi, "option_title", e.target.value)}
                            className="text-xs h-8"
                          />
                          <Input
                            placeholder="Image URL (optional)"
                            value={v.option_image || ""}
                            onChange={e => updateVariation(li, vi, "option_image", e.target.value)}
                            className="text-xs h-8"
                          />
                          <Input
                            placeholder="Short description (optional, few words)"
                            maxLength={140}
                            value={v.option_description || ""}
                            onChange={e => updateVariation(li, vi, "option_description", e.target.value)}
                            className="text-xs h-8 sm:col-span-2"
                          />
                        </div>
                      </div>
                    ))}
                    <Button size="sm" variant="ghost" onClick={() => addVariation(li)} className="text-xs"><Plus className="mr-1 h-3 w-3" /> Add Price Option</Button>
                  </div>
                </div>
              ))}
              {listings.length === 0 && <p className="text-sm text-muted-foreground">No market listings. Click "Add Market" to add pricing for specific markets.</p>}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
              <Button onClick={handleSave}>{editingProduct ? "Save Changes" : "Create Product"}</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Confirm */}
      <Dialog open={!!deleteModal} onOpenChange={(open) => { if (!open) setDeleteModal(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Delete Product</DialogTitle></DialogHeader>
          <DialogDescription>Are you sure you want to delete <strong>{deleteModal?.name}</strong>?</DialogDescription>
          <Textarea placeholder="Enter reason for deletion (required)..." value={deleteReason} onChange={e => setDeleteReason(e.target.value)} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDeleteModal(null)}>Cancel</Button>
            <Button variant="destructive" onClick={handleDelete} disabled={!deleteReason.trim()}>Delete Product</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AdminProductManagement;
