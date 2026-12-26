import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Tag, Plus, Trash2, ToggleLeft, ToggleRight } from "lucide-react";
import { formatDateTime } from "@/lib/formatters";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";

export default function AdminDiscountManagement() {
  const [discounts, setDiscounts] = useState<any[]>([]);
  const [listings, setListings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState({
    listing_id: "",
    discount_type: "percentage",
    discount_value: 10,
    active: true,
    starts_at: "",
    expires_at: "",
  });

  const fetchData = async () => {
    setLoading(true);
    const [{ data: d }, { data: l }] = await Promise.all([
      supabase.from("product_discounts").select("*, product_market_listings(product_id, products(name), markets(name), seller_id, profiles!product_market_listings_seller_id_fkey(full_name), product_variations(price))"),
      supabase.from("product_market_listings").select("id, product_id, products(name), markets(name)"),
    ]);
    setDiscounts(d || []);
    setListings(l || []);
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, []);

  const handleAdd = async () => {
    if (!form.listing_id) { toast.error("Select a product listing"); return; }
    const { error } = await supabase.from("product_discounts").insert({
      listing_id: form.listing_id,
      discount_type: form.discount_type,
      discount_value: form.discount_value,
      active: form.active,
      starts_at: form.starts_at || null,
      expires_at: form.expires_at || null,
    });
    if (error) { toast.error("Failed to add discount"); return; }
    toast.success("Discount added");
    setAddOpen(false);
    setForm({ listing_id: "", discount_type: "percentage", discount_value: 10, active: true, starts_at: "", expires_at: "" });
    fetchData();
  };

  const handleToggle = async (id: string, active: boolean) => {
    await supabase.from("product_discounts").update({ active } as any).eq("id", id);
    fetchData();
  };

  const handleDelete = async (id: string) => {
    await supabase.from("product_discounts").delete().eq("id", id);
    toast.success("Discount removed");
    fetchData();
  };

  const isExpired = (d: any) => d.expires_at && new Date(d.expires_at) < new Date();
  const isScheduled = (d: any) => d.starts_at && new Date(d.starts_at) > new Date();

  if (loading) {
    return <div className="flex items-center justify-center py-20"><div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" /></div>;
  }

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Tag className="h-5 w-5 text-primary" />
          <h2 className="text-lg font-semibold text-foreground">Product Discounts</h2>
        </div>
        <Button size="sm" className="rounded-xl" onClick={() => setAddOpen(true)}>
          <Plus className="h-4 w-4 mr-1" /> Add Discount
        </Button>
      </div>

      <div className="overflow-x-auto rounded-xl border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/50">
              <th className="px-4 py-3 text-left font-semibold text-foreground">Product</th>
              <th className="px-4 py-3 text-left font-semibold text-foreground">Market</th>
              <th className="px-4 py-3 text-left font-semibold text-foreground">Seller</th>
              <th className="px-4 py-3 text-left font-semibold text-foreground">Type</th>
              <th className="px-4 py-3 text-left font-semibold text-foreground">Value</th>
              <th className="px-4 py-3 text-left font-semibold text-foreground">Original Price</th>
              <th className="px-4 py-3 text-left font-semibold text-foreground">Discounted Price</th>
              <th className="px-4 py-3 text-left font-semibold text-foreground">Schedule</th>
              <th className="px-4 py-3 text-left font-semibold text-foreground">Status</th>
              <th className="px-4 py-3 text-left font-semibold text-foreground">Active</th>
              <th className="px-4 py-3 text-right font-semibold text-foreground">Actions</th>
            </tr>
          </thead>
          <tbody>
            {discounts.map(d => {
              // Get lowest variation price as representative original price
              const variations = d.product_market_listings?.product_variations || [];
              const lowestPrice = variations.length > 0
                ? Math.min(...variations.map((v: any) => Number(v.price)))
                : 0;
              const discountedPrice = d.discount_type === "percentage"
                ? Math.round(lowestPrice * (1 - d.discount_value / 100))
                : Math.max(0, lowestPrice - d.discount_value);

              return (
              <tr key={d.id} className="border-b hover:bg-muted/30 transition-colors">
                <td className="px-4 py-3 text-foreground">{d.product_market_listings?.products?.name || "—"}</td>
                <td className="px-4 py-3 text-muted-foreground">{d.product_market_listings?.markets?.name || "—"}</td>
                <td className="px-4 py-3 text-muted-foreground text-xs">{d.product_market_listings?.profiles?.full_name || "—"}</td>
                <td className="px-4 py-3 capitalize text-foreground">{d.discount_type}</td>
                <td className="px-4 py-3 font-semibold text-foreground">
                  {d.discount_type === "percentage" ? `${d.discount_value}%` : `${Number(d.discount_value).toLocaleString()} RWF`}
                </td>
                <td className="px-4 py-3 text-muted-foreground line-through">
                  {lowestPrice > 0 ? `${lowestPrice.toLocaleString()} RWF` : "—"}
                </td>
                <td className="px-4 py-3 font-semibold text-primary">
                  {lowestPrice > 0 ? `${discountedPrice.toLocaleString()} RWF` : "—"}
                </td>
                <td className="px-4 py-3 text-xs text-muted-foreground">
                  {d.starts_at ? formatDateTime(d.starts_at) : "—"} → {d.expires_at ? formatDateTime(d.expires_at) : "∞"}
                </td>
                <td className="px-4 py-3">
                  {isExpired(d) ? (
                    <Badge variant="destructive" className="text-[10px]">Expired</Badge>
                  ) : isScheduled(d) ? (
                    <Badge variant="secondary" className="text-[10px]">Scheduled</Badge>
                  ) : d.active ? (
                    <Badge className="text-[10px] bg-primary/10 text-primary">Live</Badge>
                  ) : (
                    <Badge variant="outline" className="text-[10px]">Inactive</Badge>
                  )}
                </td>
                <td className="px-4 py-3">
                  <Switch checked={d.active} onCheckedChange={(v) => handleToggle(d.id, v)} />
                </td>
                <td className="px-4 py-3 text-right">
                  <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive" onClick={() => handleDelete(d.id)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </td>
              </tr>
              );
            })}
            {discounts.length === 0 && (
              <tr><td colSpan={11} className="px-4 py-8 text-center text-muted-foreground">No discounts configured</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Product Discount</DialogTitle>
            <DialogDescription className="sr-only">Choose the product listing, discount type, amount, and schedule.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Product Listing</Label>
              <Select value={form.listing_id} onValueChange={v => setForm(f => ({ ...f, listing_id: v }))}>
                <SelectTrigger className="mt-1"><SelectValue placeholder="Select..." /></SelectTrigger>
                <SelectContent>
                  {listings.map(l => (
                    <SelectItem key={l.id} value={l.id}>
                      {l.products?.name} — {l.markets?.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Discount Type</Label>
              <Select value={form.discount_type} onValueChange={v => setForm(f => ({ ...f, discount_type: v }))}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="percentage">Percentage (%)</SelectItem>
                  <SelectItem value="fixed">Fixed Amount (RWF)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Value</Label>
              <Input type="number" value={form.discount_value} onChange={e => setForm(f => ({ ...f, discount_value: Number(e.target.value) }))} className="mt-1" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Start Date (optional)</Label>
                <Input type="date" value={form.starts_at} onChange={e => setForm(f => ({ ...f, starts_at: e.target.value }))} className="mt-1" />
              </div>
              <div>
                <Label>Expiry Date (optional)</Label>
                <Input type="date" value={form.expires_at} onChange={e => setForm(f => ({ ...f, expires_at: e.target.value }))} className="mt-1" />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Switch checked={form.active} onCheckedChange={v => setForm(f => ({ ...f, active: v }))} />
              <Label>Active immediately</Label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddOpen(false)}>Cancel</Button>
            <Button onClick={handleAdd}>Add Discount</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
