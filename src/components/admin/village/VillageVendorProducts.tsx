import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Trash2, Plus } from "lucide-react";
import { toast } from "sonner";

const VillageVendorProducts = () => {
  const [vendors, setVendors] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [vendorId, setVendorId] = useState("");
  const [vps, setVps] = useState<any[]>([]);
  const [form, setForm] = useState({ product_id: "", unit: "", price: 0 });

  useEffect(() => {
    supabase.from("village_vendors").select("id, name, business_name").order("name").then(({ data }) => setVendors(data || []));
    supabase.from("village_products").select("*").order("name").then(({ data }) => setProducts(data || []));
  }, []);

  const load = () => {
    if (!vendorId) return setVps([]);
    supabase.from("village_vendor_products").select("*, village_products(name)").eq("vendor_id", vendorId).then(({ data }) => setVps(data || []));
  };
  useEffect(() => { load(); }, [vendorId]);

  const add = async () => {
    if (!vendorId || !form.product_id || !form.unit || !form.price) return toast.error("Fill all fields");
    const { error } = await supabase.from("village_vendor_products").insert({ ...form, vendor_id: vendorId });
    if (error) return toast.error(error.message);
    setForm({ product_id: "", unit: "", price: 0 }); load();
  };
  const del = async (id: string) => {
    await supabase.from("village_vendor_products").delete().eq("id", id);
    load();
  };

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
            <div className="grid md:grid-cols-4 gap-2">
              <Select value={form.product_id} onValueChange={(v) => {
                const p = products.find(x => x.id === v);
                setForm({ ...form, product_id: v, unit: p?.default_unit || "" });
              }}>
                <SelectTrigger><SelectValue placeholder="Product" /></SelectTrigger>
                <SelectContent>{products.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
              </Select>
              <Input placeholder="Unit" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} />
              <Input type="number" placeholder="Price" value={form.price} onChange={(e) => setForm({ ...form, price: Number(e.target.value) })} />
              <Button onClick={add}><Plus className="h-4 w-4 mr-2" /> Add</Button>
            </div>
          </Card>
          <Card className="p-4">
            <h3 className="font-semibold mb-3">Offerings ({vps.length})</h3>
            {vps.map((vp) => (
              <div key={vp.id} className="flex justify-between p-2 border rounded mb-2">
                <span>{vp.village_products?.name} — {vp.price} RWF / {vp.unit}</span>
                <Button variant="ghost" size="icon" onClick={() => del(vp.id)}><Trash2 className="h-4 w-4" /></Button>
              </div>
            ))}
          </Card>
        </>
      )}
    </div>
  );
};

export default VillageVendorProducts;
