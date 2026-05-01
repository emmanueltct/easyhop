import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Trash2, Plus, Pencil, Check, X, Send } from "lucide-react";
import { toast } from "sonner";
import { VillageVendorGuard } from "@/hooks/useCurrentVillageVendor";

const VillageVendorProductsPage = () => (
  <VillageVendorGuard title="My Products">
    {(vendor) => <Inner vendorId={vendor.id} />}
  </VillageVendorGuard>
);

const Inner = ({ vendorId }: { vendorId: string }) => {
  const [products, setProducts] = useState<any[]>([]);
  const [units, setUnits] = useState<any[]>([]);
  const [vps, setVps] = useState<any[]>([]);
  const [proposals, setProposals] = useState<any[]>([]);

  const [form, setForm] = useState({ product_id: "", pricing_mode: "unit", unit: "", price: 0, discount_amount: 0 });
  const [editId, setEditId] = useState<string | null>(null);
  const [edit, setEdit] = useState<any>({});

  const [proposal, setProposal] = useState({ name: "", default_unit: "piece", allow_amount_based: false, image_url: "", notes: "" });

  const loadAll = async () => {
    const [pRes, uRes, vpRes, prRes] = await Promise.all([
      supabase.from("village_products").select("*, village_product_units(unit_code)").order("name"),
      supabase.from("village_units").select("code, label").order("label"),
      supabase.from("village_vendor_products").select("*, village_products(name, image_url)").eq("vendor_id", vendorId),
      supabase.from("village_product_proposals").select("*").eq("vendor_id", vendorId).order("created_at", { ascending: false }),
    ]);
    setProducts(pRes.data || []);
    setUnits(uRes.data || []);
    setVps(vpRes.data || []);
    setProposals(prRes.data || []);
  };
  useEffect(() => { loadAll(); }, [vendorId]);

  const selProduct = useMemo(() => products.find((p) => p.id === form.product_id), [products, form.product_id]);
  const allowedUnits = useMemo(
    () => (selProduct?.village_product_units || []).map((u: any) => u.unit_code),
    [selProduct],
  );

  const add = async () => {
    if (!form.product_id) return toast.error("Pick a product");
    if (!form.price || form.price <= 0) return toast.error("Price must be positive");
    if (form.discount_amount < 0 || form.discount_amount >= form.price) return toast.error("Discount must be less than price");
    if (form.pricing_mode === "unit" && !form.unit) return toast.error("Pick a unit");
    if (form.pricing_mode === "amount" && !selProduct?.allow_amount_based) return toast.error("Product does not allow amount-based pricing");

    const payload = {
      vendor_id: vendorId, product_id: form.product_id, pricing_mode: form.pricing_mode,
      unit: form.pricing_mode === "unit" ? form.unit : "amount",
      price: form.price, discount_amount: form.discount_amount,
    };
    const { error } = await supabase.from("village_vendor_products").insert(payload);
    if (error) return toast.error(error.message);
    setForm({ product_id: "", pricing_mode: "unit", unit: "", price: 0, discount_amount: 0 });
    loadAll();
  };

  const startEdit = (vp: any) => {
    setEditId(vp.id);
    setEdit({ price: vp.price, discount_amount: vp.discount_amount, available: vp.available });
  };
  const saveEdit = async () => {
    if (!editId) return;
    const { error } = await supabase.from("village_vendor_products").update(edit).eq("id", editId);
    if (error) return toast.error(error.message);
    setEditId(null); loadAll();
  };
  const del = async (id: string) => {
    if (!confirm("Remove this product from your offerings?")) return;
    await supabase.from("village_vendor_products").delete().eq("id", id);
    loadAll();
  };

  const submitProposal = async () => {
    if (!proposal.name.trim()) return toast.error("Product name required");
    const { error } = await supabase.from("village_product_proposals").insert({
      vendor_id: vendorId,
      name: proposal.name.trim(),
      default_unit: proposal.default_unit,
      allow_amount_based: proposal.allow_amount_based,
      image_url: proposal.image_url.trim() || null,
      notes: proposal.notes.trim() || null,
    });
    if (error) return toast.error(error.message);
    toast.success("Proposal sent for admin review");
    setProposal({ name: "", default_unit: "piece", allow_amount_based: false, image_url: "", notes: "" });
    loadAll();
  };

  return (
    <Tabs defaultValue="my">
      <TabsList>
        <TabsTrigger value="my">My offerings ({vps.length})</TabsTrigger>
        <TabsTrigger value="add">Add from catalog</TabsTrigger>
        <TabsTrigger value="propose">Propose new ({proposals.filter((p) => p.status === "pending").length})</TabsTrigger>
      </TabsList>

      {/* MY OFFERINGS */}
      <TabsContent value="my" className="space-y-2">
        {vps.length === 0 && <Card className="p-6 text-center text-muted-foreground">You haven't added any products yet.</Card>}
        {vps.map((vp) => (
          <Card key={vp.id} className="p-3">
            {editId === vp.id ? (
              <div className="grid sm:grid-cols-4 gap-2 items-end">
                <div className="sm:col-span-2 font-medium">{vp.village_products?.name}</div>
                <Input type="number" value={edit.price} onChange={(e) => setEdit({ ...edit, price: Number(e.target.value) })} placeholder="Price" />
                <Input type="number" value={edit.discount_amount} onChange={(e) => setEdit({ ...edit, discount_amount: Number(e.target.value) })} placeholder="Discount" />
                <div className="flex items-center gap-2">
                  <Switch checked={edit.available} onCheckedChange={(v) => setEdit({ ...edit, available: v })} />
                  <Label className="text-sm">Available</Label>
                </div>
                <div className="sm:col-span-4 flex gap-2">
                  <Button size="sm" onClick={saveEdit}><Check className="h-4 w-4 mr-1" /> Save</Button>
                  <Button size="sm" variant="ghost" onClick={() => setEditId(null)}><X className="h-4 w-4 mr-1" /> Cancel</Button>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="font-medium">
                    {vp.village_products?.name}{" "}
                    {!vp.available && <Badge variant="outline" className="ml-1">Hidden</Badge>}
                  </div>
                  <div className="text-sm text-muted-foreground">
                    {vp.pricing_mode === "amount" ? "Custom amount" : `per ${vp.unit}`} · {vp.price} RWF
                    {vp.discount_amount > 0 && <> · −{vp.discount_amount} discount</>}
                  </div>
                </div>
                <div className="flex gap-1">
                  <Button size="sm" variant="outline" onClick={() => startEdit(vp)}><Pencil className="h-4 w-4" /></Button>
                  <Button size="sm" variant="outline" onClick={() => del(vp.id)}><Trash2 className="h-4 w-4" /></Button>
                </div>
              </div>
            )}
          </Card>
        ))}
      </TabsContent>

      {/* ADD FROM CATALOG */}
      <TabsContent value="add">
        <Card className="p-4 space-y-3">
          <h3 className="font-semibold">Add a product from the catalog</h3>
          <Select value={form.product_id} onValueChange={(v) => setForm({ ...form, product_id: v, unit: "" })}>
            <SelectTrigger><SelectValue placeholder="Pick a product" /></SelectTrigger>
            <SelectContent>
              {products.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
            </SelectContent>
          </Select>

          {selProduct && (
            <>
              <div className="flex gap-3 items-center">
                <Label className="text-sm">Pricing mode</Label>
                <Select value={form.pricing_mode} onValueChange={(v) => setForm({ ...form, pricing_mode: v, unit: "" })}>
                  <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="unit">Per unit</SelectItem>
                    {selProduct.allow_amount_based && <SelectItem value="amount">Custom amount</SelectItem>}
                  </SelectContent>
                </Select>
              </div>

              {form.pricing_mode === "unit" && (
                <Select value={form.unit} onValueChange={(v) => setForm({ ...form, unit: v })}>
                  <SelectTrigger><SelectValue placeholder="Unit (kg, piece…)" /></SelectTrigger>
                  <SelectContent>
                    {allowedUnits.length === 0 ? (
                      <SelectItem value="__none" disabled>No units allowed for this product — ask admin</SelectItem>
                    ) : allowedUnits.map((u: string) => {
                      const lbl = units.find((x) => x.code === u)?.label || u;
                      return <SelectItem key={u} value={u}>{lbl}</SelectItem>;
                    })}
                  </SelectContent>
                </Select>
              )}

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label>Price (RWF)</Label>
                  <Input type="number" value={form.price || ""} onChange={(e) => setForm({ ...form, price: Number(e.target.value) })} />
                </div>
                <div>
                  <Label>Discount (RWF, optional)</Label>
                  <Input type="number" value={form.discount_amount || ""} onChange={(e) => setForm({ ...form, discount_amount: Number(e.target.value) })} />
                </div>
              </div>

              <Button onClick={add}><Plus className="h-4 w-4 mr-2" /> Add to my offerings</Button>
            </>
          )}
        </Card>
      </TabsContent>

      {/* PROPOSE NEW */}
      <TabsContent value="propose" className="space-y-4">
        <Card className="p-4 space-y-3">
          <h3 className="font-semibold">Propose a new product to the admin</h3>
          <p className="text-sm text-muted-foreground">If the product you want to sell isn't in the catalog, propose it here. Admin will review and approve it.</p>
          <Input placeholder="Product name *" value={proposal.name} onChange={(e) => setProposal({ ...proposal, name: e.target.value })} maxLength={100} />
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label>Default unit</Label>
              <Select value={proposal.default_unit} onValueChange={(v) => setProposal({ ...proposal, default_unit: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {units.map((u) => <SelectItem key={u.code} value={u.code}>{u.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-end gap-2">
              <Switch checked={proposal.allow_amount_based} onCheckedChange={(v) => setProposal({ ...proposal, allow_amount_based: v })} />
              <Label className="text-sm">Allow custom amount</Label>
            </div>
          </div>
          <Input placeholder="Image URL (optional)" value={proposal.image_url} onChange={(e) => setProposal({ ...proposal, image_url: e.target.value })} />
          <Textarea placeholder="Notes for admin (optional)" value={proposal.notes} onChange={(e) => setProposal({ ...proposal, notes: e.target.value })} maxLength={500} />
          <Button onClick={submitProposal}><Send className="h-4 w-4 mr-2" /> Submit proposal</Button>
        </Card>

        <Card className="p-4">
          <h3 className="font-semibold mb-2">My proposals</h3>
          {proposals.length === 0 && <p className="text-sm text-muted-foreground">No proposals yet.</p>}
          <div className="space-y-2">
            {proposals.map((p) => (
              <div key={p.id} className="border rounded p-2 flex justify-between items-start gap-2">
                <div>
                  <div className="font-medium">{p.name}</div>
                  <div className="text-xs text-muted-foreground">{new Date(p.created_at).toLocaleDateString()} · default unit: {p.default_unit}</div>
                  {p.rejection_reason && <div className="text-xs text-destructive mt-1">Rejected: {p.rejection_reason}</div>}
                </div>
                <Badge variant={p.status === "approved" ? "default" : p.status === "rejected" ? "destructive" : "secondary"}>{p.status}</Badge>
              </div>
            ))}
          </div>
        </Card>
      </TabsContent>
    </Tabs>
  );
};

export default VillageVendorProductsPage;
