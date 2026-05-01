import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Trash2, Plus, Ban, CheckCircle } from "lucide-react";
import { toast } from "sonner";

const VillageVendorsAdmin = () => {
  const [areas, setAreas] = useState<any[]>([]);
  const [vendors, setVendors] = useState<any[]>([]);
  const [form, setForm] = useState({ name: "", business_name: "", phone: "", business_area_id: "", commission_percent: 5 });

  const load = async () => {
    const { data: a } = await supabase.from("village_business_areas").select("*, village_sectors(name, village_districts(name))").order("name");
    setAreas(a || []);
    const { data: v } = await supabase.from("village_vendors").select("*, village_business_areas(name)").order("created_at", { ascending: false });
    setVendors(v || []);
  };
  useEffect(() => { load(); }, []);

  const add = async () => {
    if (!form.name || !form.phone || !form.business_area_id) return toast.error("Fill required fields");
    const { error } = await supabase.from("village_vendors").insert(form);
    if (error) return toast.error(error.message);
    setForm({ name: "", business_name: "", phone: "", business_area_id: "", commission_percent: 5 });
    load();
  };

  const toggleBlock = async (v: any) => {
    await supabase.from("village_vendors").update({ blocked: !v.blocked }).eq("id", v.id);
    load();
  };
  const del = async (id: string) => {
    if (!confirm("Delete vendor?")) return;
    await supabase.from("village_vendors").delete().eq("id", id);
    load();
  };

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <h3 className="font-semibold mb-3">Add vendor</h3>
        <div className="grid md:grid-cols-2 gap-3">
          <Input placeholder="Vendor name *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <Input placeholder="Business name (optional)" value={form.business_name} onChange={(e) => setForm({ ...form, business_name: e.target.value })} />
          <Input placeholder="Phone *" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          <Input type="number" placeholder="Commission %" value={form.commission_percent} onChange={(e) => setForm({ ...form, commission_percent: Number(e.target.value) })} />
          <Select value={form.business_area_id} onValueChange={(v) => setForm({ ...form, business_area_id: v })}>
            <SelectTrigger><SelectValue placeholder="Business area *" /></SelectTrigger>
            <SelectContent>
              {areas.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.village_sectors?.village_districts?.name} / {a.village_sectors?.name} / {a.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button onClick={add}><Plus className="h-4 w-4 mr-2" /> Add Vendor</Button>
        </div>
      </Card>

      <Card className="p-4">
        <h3 className="font-semibold mb-3">Vendors ({vendors.length})</h3>
        <div className="space-y-2">
          {vendors.map((v) => (
            <div key={v.id} className="flex items-center justify-between p-3 border rounded">
              <div>
                <div className="font-medium">{v.business_name || v.name} {v.blocked && <Badge variant="destructive" className="ml-2">Blocked</Badge>}</div>
                <div className="text-sm text-muted-foreground">{v.phone} • {v.village_business_areas?.name} • {v.commission_percent}% commission</div>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => toggleBlock(v)}>
                  {v.blocked ? <CheckCircle className="h-4 w-4" /> : <Ban className="h-4 w-4" />}
                </Button>
                <Button variant="outline" size="sm" onClick={() => del(v.id)}><Trash2 className="h-4 w-4" /></Button>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
};

export default VillageVendorsAdmin;
