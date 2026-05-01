import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Trash2, Plus } from "lucide-react";
import { toast } from "sonner";

const VillageProductsAdmin = () => {
  const [products, setProducts] = useState<any[]>([]);
  const [name, setName] = useState("");
  const [unit, setUnit] = useState("piece");

  const load = () => supabase.from("village_products").select("*").order("name").then(({ data }) => setProducts(data || []));
  useEffect(() => { load(); }, []);

  const add = async () => {
    if (!name.trim()) return;
    const { error } = await supabase.from("village_products").insert({ name: name.trim(), default_unit: unit });
    if (error) return toast.error(error.message);
    setName(""); load();
  };
  const del = async (id: string) => {
    if (!confirm("Delete product?")) return;
    await supabase.from("village_products").delete().eq("id", id);
    load();
  };

  return (
    <Card className="p-4">
      <h3 className="font-semibold mb-3">Product Catalog</h3>
      <div className="flex gap-2 mb-4">
        <Input placeholder="Product name" value={name} onChange={(e) => setName(e.target.value)} />
        <Input placeholder="Default unit (kg, piece...)" value={unit} onChange={(e) => setUnit(e.target.value)} className="w-48" />
        <Button onClick={add}><Plus className="h-4 w-4 mr-2" /> Add</Button>
      </div>
      <div className="space-y-2">
        {products.map((p) => (
          <div key={p.id} className="flex items-center justify-between p-2 border rounded">
            <span>{p.name} <span className="text-sm text-muted-foreground">({p.default_unit})</span></span>
            <Button variant="ghost" size="icon" onClick={() => del(p.id)}><Trash2 className="h-4 w-4" /></Button>
          </div>
        ))}
      </div>
    </Card>
  );
};

export default VillageProductsAdmin;
