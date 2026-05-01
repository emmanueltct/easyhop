import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Trash2, Plus, Pencil, Check, X } from "lucide-react";
import { toast } from "sonner";

interface Vendor { id: string; name: string; business_name: string | null }
interface Product {
  id: string; name: string; image_url: string | null; allow_amount_based: boolean;
  village_product_units?: { unit_code: string }[];
}
interface Unit { code: string; label: string }
interface VP {
  id: string; vendor_id: string; product_id: string; unit: string; price: number;
  pricing_mode: string; discount_amount: number; available: boolean;
  village_products?: { name: string; image_url: string | null };
}

const VillageVendorProducts = () => {
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [vendorId, setVendorId] = useState("");
  const [vps, setVps] = useState<VP[]>([]);
  const [form, setForm] = useState({ product_id: "", pricing_mode: "unit", unit: "", price: 0, discount_amount: 0 });
  const [editId, setEditId] = useState<string | null>(null);
  const [edit, setEdit] = useState<any>({});

  useEffect(() => {
    supabase.from("village_vendors").select("id, name, business_name").order("name").then(({ data }) => setVendors((data as Vendor[]) || []));
    supabase.from("village_products").select("*, village_product_units(unit_code)").order("name").then(({ data }) => setProducts((data as Product[]) || []));
    supabase.from("village_units").select("code, label").order("label").then(({ data }) => setUnits((data as Unit[]) || []));
  }, []);

  const load = () => {
    if (!vendorId) return setVps([]);
    supabase.from("village_vendor_products").select("*, village_products(name, image_url)").eq("vendor_id", vendorId).then(({ data }) => setVps((data as VP[]) || []));
  };
  useEffect(() => { load(); }, [vendorId]);

  const selProduct = useMemo(() => products.find((p) => p.id === form.product_id), [products, form.product_id]);
  const allowedUnits = useMemo(() => {
    if (!selProduct) return [] as string[];
    return (selProduct.village_product_units || []).map((u) => u.unit_code);
  }, [selProduct]);

  const add = async () => {
    if (!vendorId) return toast.error("Pick a vendor");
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
    load();
  };

  const startEdit = (vp: VP) => {
    setEditId(vp.id);
    setEdit({ pricing_mode: vp.pricing_mode, unit: vp.unit, price: vp.price, discount_amount: vp.discount_amount, available: vp.available });
  };
  const saveEdit = async () => {
    if (!editId) return;
    const { error } = await supabase.from("village_vendor_products").update(edit).eq("id", editId);
    if (error) return toast.error(error.message);
    setEditId(null); load();
  };
  const del = async (id: string) => {
    if (!confirm("Remove this offering?")) return;
    await supabase.from("village_vendor_products").delete().eq("id", id);
    load();
  };

  const unitLabel = (code: string) => units.find((u) => u.code === code)?.label || code;

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <h3 className="font-semibold mb-3">Select vendor</h3>
        <Select value={vendorId} onValueChange={setVendorId}>
          <SelectTrigger><SelectValue placeholder="Choose vendor" /></SelectTrigger>
          <SelectContent>
            {vendors.map((v) => <SelectItem key={v.id} value={v.id}>{v.business_name || v.name}</SelectItem>)}
          </SelectContent>
        </Select>
      </Card>

      {vendorId && (
        <>
          <Card className="p-4">
            <h3 className="font-semibold mb-3">Add product offering</h3>
            <div className="grid md:grid-cols-3 gap-2">
              <Select value={form.product_id} onValueChange={(v) => setForm({ ...form, product_id: v, unit: "" })}>
                <SelectTrigger><SelectValue placeholder="Product *" /></SelectTrigger>
                <SelectContent>{products.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
              </Select>

              <Select value={form.pricing_mode} onValueChange={(v) => setForm({ ...form, pricing_mode: v, unit: "" })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="unit">By unit</SelectItem>
                  {selProduct?.allow_amount_based && <SelectItem value="amount">By amount (custom)</SelectItem>}
                </SelectContent>
              </Select>

              {form.pricing_mode === "unit" ? (
                <Select value={form.unit} onValueChange={(v) => setForm({ ...form, unit: v })} disabled={!selProduct}>
                  <SelectTrigger><SelectValue placeholder="Unit *" /></SelectTrigger>
                  <SelectContent>
                    {allowedUnits.length === 0 && <div className="px-3 py-2 text-xs text-muted-foreground">No units configured for this product</div>}
                    {allowedUnits.map((c) => <SelectItem key={c} value={c}>{unitLabel(c)} ({c})</SelectItem>)}
                  </SelectContent>
                </Select>
              ) : (
                <div className="flex items-center text-sm text-muted-foreground px-3">Custom amount / bundle</div>
              )}

              <Input type="number" placeholder="Price (RWF) *" value={form.price || ""} onChange={(e) => setForm({ ...form, price: Number(e.target.value) })} />
              <Input type="number" placeholder="Discount (RWF, optional)" value={form.discount_amount || ""} onChange={(e) => setForm({ ...form, discount_amount: Number(e.target.value) })} />
              <Button onClick={add}><Plus className="h-4 w-4 mr-2" /> Add</Button>
            </div>
          </Card>

          <Card className="p-4">
            <h3 className="font-semibold mb-3">Offerings ({vps.length})</h3>
            <div className="space-y-2">
              {vps.map((vp) => (
                <div key={vp.id} className="border rounded p-3">
                  {editId === vp.id ? (
                    <div className="grid md:grid-cols-4 gap-2">
                      <Select value={edit.pricing_mode} onValueChange={(v) => setEdit({ ...edit, pricing_mode: v, unit: v === "amount" ? "amount" : edit.unit })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="unit">By unit</SelectItem>
                          <SelectItem value="amount">By amount</SelectItem>
                        </SelectContent>
                      </Select>
                      {edit.pricing_mode === "unit" ? (
                        <Input value={edit.unit} onChange={(e) => setEdit({ ...edit, unit: e.target.value })} placeholder="unit code" />
                      ) : <div />}
                      <Input type="number" value={edit.price} onChange={(e) => setEdit({ ...edit, price: Number(e.target.value) })} />
                      <Input type="number" value={edit.discount_amount} onChange={(e) => setEdit({ ...edit, discount_amount: Number(e.target.value) })} />
                      <div className="flex gap-2 md:col-span-4">
                        <Button size="sm" onClick={saveEdit}><Check className="h-4 w-4 mr-1" />Save</Button>
                        <Button size="sm" variant="ghost" onClick={() => setEditId(null)}><X className="h-4 w-4 mr-1" />Cancel</Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex justify-between items-center">
                      <div className="flex items-center gap-3">
                        {vp.village_products?.image_url ? <img src={vp.village_products.image_url} alt="" className="h-10 w-10 rounded object-cover border" /> : <div className="h-10 w-10 rounded bg-muted" />}
                        <div>
                          <div className="font-medium">{vp.village_products?.name}</div>
                          <div className="text-xs text-muted-foreground">
                            {vp.pricing_mode === "amount" ? <Badge variant="secondary" className="mr-1">amount</Badge> : <Badge variant="secondary" className="mr-1">{unitLabel(vp.unit)}</Badge>}
                            {vp.price} RWF{vp.discount_amount > 0 && <> • discount −{vp.discount_amount}</>}
                          </div>
                        </div>
                      </div>
                      <div className="flex gap-1">
                        <Button variant="ghost" size="icon" onClick={() => startEdit(vp)}><Pencil className="h-4 w-4" /></Button>
                        <Button variant="ghost" size="icon" onClick={() => del(vp.id)}><Trash2 className="h-4 w-4" /></Button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
              {vps.length === 0 && <p className="text-sm text-muted-foreground">No offerings yet.</p>}
            </div>
          </Card>
        </>
      )}
    </div>
  );
};

export default VillageVendorProducts;
