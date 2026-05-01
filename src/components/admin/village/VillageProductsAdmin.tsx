import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Trash2, Plus, Pencil, Check, X, Upload } from "lucide-react";
import { toast } from "sonner";

interface Unit { id: string; code: string; label: string }
interface Product {
  id: string; name: string; default_unit: string; image_url: string | null;
  allow_amount_based: boolean;
  village_product_units?: { unit_code: string }[];
}

const VillageProductsAdmin = () => {
  const [products, setProducts] = useState<Product[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [form, setForm] = useState<{ name: string; image_url: string; allow_amount_based: boolean; selectedUnits: string[] }>({
    name: "", image_url: "", allow_amount_based: false, selectedUnits: [],
  });
  const [uploading, setUploading] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [edit, setEdit] = useState<{ name: string; image_url: string; allow_amount_based: boolean; selectedUnits: string[] }>({
    name: "", image_url: "", allow_amount_based: false, selectedUnits: [],
  });

  const load = async () => {
    const [p, u] = await Promise.all([
      supabase.from("village_products").select("*, village_product_units(unit_code)").order("name"),
      supabase.from("village_units").select("*").order("label"),
    ]);
    setProducts((p.data as Product[]) || []);
    setUnits((u.data as Unit[]) || []);
  };
  useEffect(() => { load(); }, []);

  const uploadImage = async (file: File, setUrl: (u: string) => void) => {
    setUploading(true);
    try {
      const ext = file.name.split(".").pop() || "jpg";
      const path = `${crypto.randomUUID()}.${ext}`;
      const { error } = await supabase.storage.from("village-products").upload(path, file, { upsert: false });
      if (error) throw error;
      const { data } = supabase.storage.from("village-products").getPublicUrl(path);
      setUrl(data.publicUrl);
    } catch (e: any) {
      toast.error(e.message || "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const syncUnits = async (productId: string, unitCodes: string[]) => {
    await supabase.from("village_product_units").delete().eq("product_id", productId);
    if (unitCodes.length > 0) {
      await supabase.from("village_product_units").insert(unitCodes.map((c) => ({ product_id: productId, unit_code: c })));
    }
  };

  const add = async () => {
    if (!form.name.trim()) return toast.error("Enter product name");
    if (form.selectedUnits.length === 0 && !form.allow_amount_based) return toast.error("Pick at least one unit or enable amount-based");
    const default_unit = form.selectedUnits[0] || "amount";
    const { data, error } = await supabase.from("village_products").insert({
      name: form.name.trim(), default_unit, image_url: form.image_url || null, allow_amount_based: form.allow_amount_based,
    }).select().single();
    if (error) return toast.error(error.message);
    await syncUnits(data.id, form.selectedUnits);
    setForm({ name: "", image_url: "", allow_amount_based: false, selectedUnits: [] });
    load();
  };

  const startEdit = (p: Product) => {
    setEditId(p.id);
    setEdit({
      name: p.name, image_url: p.image_url || "",
      allow_amount_based: p.allow_amount_based,
      selectedUnits: (p.village_product_units || []).map((u) => u.unit_code),
    });
  };
  const saveEdit = async () => {
    if (!editId) return;
    if (edit.selectedUnits.length === 0 && !edit.allow_amount_based) return toast.error("At least one unit or amount-based");
    const default_unit = edit.selectedUnits[0] || "amount";
    const { error } = await supabase.from("village_products").update({
      name: edit.name.trim(), image_url: edit.image_url || null, allow_amount_based: edit.allow_amount_based, default_unit,
    }).eq("id", editId);
    if (error) return toast.error(error.message);
    await syncUnits(editId, edit.selectedUnits);
    setEditId(null); load();
  };
  const del = async (id: string) => {
    if (!confirm("Delete product? Vendor offerings using it will be removed.")) return;
    const { error } = await supabase.from("village_products").delete().eq("id", id);
    if (error) return toast.error(error.message);
    load();
  };

  const toggleUnit = (set: "form" | "edit", code: string) => {
    if (set === "form") {
      const has = form.selectedUnits.includes(code);
      setForm({ ...form, selectedUnits: has ? form.selectedUnits.filter((c) => c !== code) : [...form.selectedUnits, code] });
    } else {
      const has = edit.selectedUnits.includes(code);
      setEdit({ ...edit, selectedUnits: has ? edit.selectedUnits.filter((c) => c !== code) : [...edit.selectedUnits, code] });
    }
  };

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <h3 className="font-semibold mb-3">Add product</h3>
        <div className="grid gap-3">
          <Input placeholder="Product name *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />

          <div>
            <Label className="text-sm mb-1 block">Product image</Label>
            <div className="flex items-center gap-3">
              {form.image_url && <img src={form.image_url} alt="" className="h-16 w-16 rounded object-cover border" />}
              <label className="inline-flex items-center gap-2 px-3 py-2 border rounded cursor-pointer hover:bg-muted">
                <Upload className="h-4 w-4" />
                <span className="text-sm">{uploading ? "Uploading…" : "Upload image"}</span>
                <input type="file" accept="image/*" className="hidden" onChange={(e) => {
                  const f = e.target.files?.[0]; if (f) uploadImage(f, (u) => setForm((s) => ({ ...s, image_url: u })));
                }} />
              </label>
              {form.image_url && <Button variant="ghost" size="sm" onClick={() => setForm({ ...form, image_url: "" })}>Remove</Button>}
            </div>
          </div>

          <div>
            <Label className="text-sm mb-2 block">Supported units</Label>
            <div className="flex flex-wrap gap-3">
              {units.map((u) => (
                <label key={u.id} className="flex items-center gap-2 text-sm">
                  <Checkbox checked={form.selectedUnits.includes(u.code)} onCheckedChange={() => toggleUnit("form", u.code)} />
                  {u.label} <span className="text-xs text-muted-foreground">({u.code})</span>
                </label>
              ))}
              {units.length === 0 && <span className="text-sm text-muted-foreground">No units yet — add some in the Units tab.</span>}
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={form.allow_amount_based} onCheckedChange={(v) => setForm({ ...form, allow_amount_based: !!v })} />
            Allow amount-based pricing (custom bundle/amount)
          </label>

          <Button onClick={add} className="w-fit"><Plus className="h-4 w-4 mr-2" /> Add product</Button>
        </div>
      </Card>

      <Card className="p-4">
        <h3 className="font-semibold mb-3">Catalog ({products.length})</h3>
        <div className="space-y-2">
          {products.map((p) => (
            <div key={p.id} className="border rounded p-3">
              {editId === p.id ? (
                <div className="grid gap-3">
                  <Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
                  <div className="flex items-center gap-3">
                    {edit.image_url && <img src={edit.image_url} alt="" className="h-16 w-16 rounded object-cover border" />}
                    <label className="inline-flex items-center gap-2 px-3 py-2 border rounded cursor-pointer hover:bg-muted">
                      <Upload className="h-4 w-4" />
                      <span className="text-sm">{uploading ? "Uploading…" : "Change image"}</span>
                      <input type="file" accept="image/*" className="hidden" onChange={(e) => {
                        const f = e.target.files?.[0]; if (f) uploadImage(f, (u) => setEdit((s) => ({ ...s, image_url: u })));
                      }} />
                    </label>
                    {edit.image_url && <Button variant="ghost" size="sm" onClick={() => setEdit({ ...edit, image_url: "" })}>Remove</Button>}
                  </div>
                  <div className="flex flex-wrap gap-3">
                    {units.map((u) => (
                      <label key={u.id} className="flex items-center gap-2 text-sm">
                        <Checkbox checked={edit.selectedUnits.includes(u.code)} onCheckedChange={() => toggleUnit("edit", u.code)} />
                        {u.label} <span className="text-xs text-muted-foreground">({u.code})</span>
                      </label>
                    ))}
                  </div>
                  <label className="flex items-center gap-2 text-sm">
                    <Checkbox checked={edit.allow_amount_based} onCheckedChange={(v) => setEdit({ ...edit, allow_amount_based: !!v })} />
                    Allow amount-based pricing
                  </label>
                  <div className="flex gap-2">
                    <Button size="sm" onClick={saveEdit}><Check className="h-4 w-4 mr-1" /> Save</Button>
                    <Button size="sm" variant="ghost" onClick={() => setEditId(null)}><X className="h-4 w-4 mr-1" /> Cancel</Button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    {p.image_url ? (
                      <img src={p.image_url} alt={p.name} className="h-12 w-12 rounded object-cover border" />
                    ) : (
                      <div className="h-12 w-12 rounded bg-muted" />
                    )}
                    <div>
                      <div className="font-medium">{p.name}</div>
                      <div className="text-xs text-muted-foreground">
                        Units: {(p.village_product_units || []).map((u) => u.unit_code).join(", ") || "—"}
                        {p.allow_amount_based && " • amount-based ✓"}
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <Button variant="ghost" size="icon" onClick={() => startEdit(p)}><Pencil className="h-4 w-4" /></Button>
                    <Button variant="ghost" size="icon" onClick={() => del(p.id)}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                </div>
              )}
            </div>
          ))}
          {products.length === 0 && <p className="text-sm text-muted-foreground">No products yet.</p>}
        </div>
      </Card>
    </div>
  );
};

export default VillageProductsAdmin;
