import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Trash2, Plus, Pencil, Check, X } from "lucide-react";
import { toast } from "sonner";

interface Row { id: string; name: string }
interface Area extends Row { transport_cost: number; sector_id: string }

const VillageLocations = () => {
  const [districts, setDistricts] = useState<Row[]>([]);
  const [sectors, setSectors] = useState<(Row & { district_id: string })[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);

  // create forms
  const [newDistrict, setNewDistrict] = useState("");
  const [secForm, setSecForm] = useState({ name: "", district_id: "" });
  const [areaForm, setAreaForm] = useState({ name: "", district_id: "", sector_id: "", transport_cost: 0 });

  // edit
  const [editing, setEditing] = useState<{ kind: "d" | "s" | "a"; id: string; data: any } | null>(null);

  const loadAll = async () => {
    const [d, s, a] = await Promise.all([
      supabase.from("village_districts").select("*").order("name"),
      supabase.from("village_sectors").select("*").order("name"),
      supabase.from("village_business_areas").select("*").order("name"),
    ]);
    setDistricts((d.data as Row[]) || []);
    setSectors((s.data as any) || []);
    setAreas((a.data as Area[]) || []);
  };
  useEffect(() => { loadAll(); }, []);

  // Districts
  const addDistrict = async () => {
    if (!newDistrict.trim()) return;
    const { error } = await supabase.from("village_districts").insert({ name: newDistrict.trim() });
    if (error) return toast.error(error.message);
    setNewDistrict(""); loadAll();
  };
  const delDistrict = async (id: string) => {
    if (!confirm("Delete district and all its sectors/business centers?")) return;
    const { error } = await supabase.from("village_districts").delete().eq("id", id);
    if (error) return toast.error(error.message);
    loadAll();
  };

  // Sectors
  const addSector = async () => {
    if (!secForm.name.trim() || !secForm.district_id) return toast.error("Select district and enter name");
    const { error } = await supabase.from("village_sectors").insert({ name: secForm.name.trim(), district_id: secForm.district_id });
    if (error) return toast.error(error.message);
    setSecForm({ name: "", district_id: "" }); loadAll();
  };
  const delSector = async (id: string) => {
    if (!confirm("Delete sector and its business centers?")) return;
    const { error } = await supabase.from("village_sectors").delete().eq("id", id);
    if (error) return toast.error(error.message);
    loadAll();
  };

  // Business Areas
  const sectorsForDistrict = (did: string) => sectors.filter((s) => s.district_id === did);
  const addArea = async () => {
    if (!areaForm.name.trim() || !areaForm.sector_id) return toast.error("Pick district + sector and enter name");
    const { error } = await supabase.from("village_business_areas").insert({
      name: areaForm.name.trim(), sector_id: areaForm.sector_id, transport_cost: areaForm.transport_cost,
    });
    if (error) return toast.error(error.message);
    setAreaForm({ name: "", district_id: "", sector_id: "", transport_cost: 0 }); loadAll();
  };
  const delArea = async (id: string) => {
    if (!confirm("Delete business center?")) return;
    const { error } = await supabase.from("village_business_areas").delete().eq("id", id);
    if (error) return toast.error(error.message);
    loadAll();
  };

  const saveEdit = async () => {
    if (!editing) return;
    const tbl = editing.kind === "d" ? "village_districts" : editing.kind === "s" ? "village_sectors" : "village_business_areas";
    const { error } = await supabase.from(tbl).update(editing.data).eq("id", editing.id);
    if (error) return toast.error(error.message);
    setEditing(null); loadAll();
  };

  const sectorName = (id: string) => sectors.find((s) => s.id === id)?.name || "—";
  const districtName = (id: string) => districts.find((d) => d.id === id)?.name || "—";
  const districtForSector = (sid: string) => districts.find((d) => d.id === sectors.find((s) => s.id === sid)?.district_id)?.name || "—";

  return (
    <div className="space-y-4">
      {/* Districts */}
      <Card className="p-4">
        <h3 className="font-semibold mb-3">Districts</h3>
        <div className="flex gap-2 mb-3">
          <Input placeholder="District name" value={newDistrict} onChange={(e) => setNewDistrict(e.target.value)} />
          <Button onClick={addDistrict}><Plus className="h-4 w-4 mr-2" />Add</Button>
        </div>
        <div className="space-y-1">
          {districts.map((d) => (
            <div key={d.id} className="flex items-center justify-between p-2 border rounded">
              {editing?.kind === "d" && editing.id === d.id ? (
                <div className="flex gap-2 flex-1">
                  <Input value={editing.data.name} onChange={(e) => setEditing({ ...editing, data: { name: e.target.value } })} />
                  <Button size="icon" variant="outline" onClick={saveEdit}><Check className="h-4 w-4" /></Button>
                  <Button size="icon" variant="ghost" onClick={() => setEditing(null)}><X className="h-4 w-4" /></Button>
                </div>
              ) : (
                <>
                  <span>{d.name}</span>
                  <div className="flex gap-1">
                    <Button variant="ghost" size="icon" onClick={() => setEditing({ kind: "d", id: d.id, data: { name: d.name } })}><Pencil className="h-4 w-4" /></Button>
                    <Button variant="ghost" size="icon" onClick={() => delDistrict(d.id)}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      </Card>

      {/* Sectors */}
      <Card className="p-4">
        <h3 className="font-semibold mb-3">Sectors</h3>
        <div className="grid md:grid-cols-3 gap-2 mb-3">
          <Select value={secForm.district_id} onValueChange={(v) => setSecForm({ ...secForm, district_id: v })}>
            <SelectTrigger><SelectValue placeholder="Select district *" /></SelectTrigger>
            <SelectContent>{districts.map((d) => <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>)}</SelectContent>
          </Select>
          <Input placeholder="Sector name" value={secForm.name} onChange={(e) => setSecForm({ ...secForm, name: e.target.value })} />
          <Button onClick={addSector}><Plus className="h-4 w-4 mr-2" />Add sector</Button>
        </div>
        <div className="space-y-1">
          {sectors.map((s) => (
            <div key={s.id} className="flex items-center justify-between p-2 border rounded">
              {editing?.kind === "s" && editing.id === s.id ? (
                <div className="grid md:grid-cols-3 gap-2 flex-1">
                  <Select value={editing.data.district_id} onValueChange={(v) => setEditing({ ...editing, data: { ...editing.data, district_id: v } })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{districts.map((d) => <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>)}</SelectContent>
                  </Select>
                  <Input value={editing.data.name} onChange={(e) => setEditing({ ...editing, data: { ...editing.data, name: e.target.value } })} />
                  <div className="flex gap-1">
                    <Button size="icon" variant="outline" onClick={saveEdit}><Check className="h-4 w-4" /></Button>
                    <Button size="icon" variant="ghost" onClick={() => setEditing(null)}><X className="h-4 w-4" /></Button>
                  </div>
                </div>
              ) : (
                <>
                  <span>{s.name} <span className="text-xs text-muted-foreground">— {districtName(s.district_id)}</span></span>
                  <div className="flex gap-1">
                    <Button variant="ghost" size="icon" onClick={() => setEditing({ kind: "s", id: s.id, data: { name: s.name, district_id: s.district_id } })}><Pencil className="h-4 w-4" /></Button>
                    <Button variant="ghost" size="icon" onClick={() => delSector(s.id)}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      </Card>

      {/* Business areas */}
      <Card className="p-4">
        <h3 className="font-semibold mb-3">Business Centers</h3>
        <div className="grid md:grid-cols-5 gap-2 mb-3">
          <Select value={areaForm.district_id} onValueChange={(v) => setAreaForm({ ...areaForm, district_id: v, sector_id: "" })}>
            <SelectTrigger><SelectValue placeholder="District *" /></SelectTrigger>
            <SelectContent>{districts.map((d) => <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>)}</SelectContent>
          </Select>
          <Select value={areaForm.sector_id} onValueChange={(v) => setAreaForm({ ...areaForm, sector_id: v })} disabled={!areaForm.district_id}>
            <SelectTrigger><SelectValue placeholder="Sector *" /></SelectTrigger>
            <SelectContent>{sectorsForDistrict(areaForm.district_id).map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
          </Select>
          <Input placeholder="Business center name" value={areaForm.name} onChange={(e) => setAreaForm({ ...areaForm, name: e.target.value })} />
          <Input type="number" placeholder="Transport cost (RWF)" value={areaForm.transport_cost} onChange={(e) => setAreaForm({ ...areaForm, transport_cost: Number(e.target.value) })} />
          <Button onClick={addArea}><Plus className="h-4 w-4 mr-2" />Add</Button>
        </div>
        <div className="space-y-1">
          {areas.map((a) => (
            <div key={a.id} className="flex items-center justify-between p-2 border rounded">
              {editing?.kind === "a" && editing.id === a.id ? (
                <div className="grid md:grid-cols-4 gap-2 flex-1">
                  <Select value={editing.data.sector_id} onValueChange={(v) => setEditing({ ...editing, data: { ...editing.data, sector_id: v } })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{sectors.map((s) => <SelectItem key={s.id} value={s.id}>{districtName(s.district_id)} / {s.name}</SelectItem>)}</SelectContent>
                  </Select>
                  <Input value={editing.data.name} onChange={(e) => setEditing({ ...editing, data: { ...editing.data, name: e.target.value } })} />
                  <Input type="number" value={editing.data.transport_cost} onChange={(e) => setEditing({ ...editing, data: { ...editing.data, transport_cost: Number(e.target.value) } })} />
                  <div className="flex gap-1">
                    <Button size="icon" variant="outline" onClick={saveEdit}><Check className="h-4 w-4" /></Button>
                    <Button size="icon" variant="ghost" onClick={() => setEditing(null)}><X className="h-4 w-4" /></Button>
                  </div>
                </div>
              ) : (
                <>
                  <div>
                    <div>{a.name}</div>
                    <div className="text-xs text-muted-foreground">{districtForSector(a.sector_id)} / {sectorName(a.sector_id)} • Transport {a.transport_cost} RWF</div>
                  </div>
                  <div className="flex gap-1">
                    <Button variant="ghost" size="icon" onClick={() => setEditing({ kind: "a", id: a.id, data: { name: a.name, sector_id: a.sector_id, transport_cost: a.transport_cost } })}><Pencil className="h-4 w-4" /></Button>
                    <Button variant="ghost" size="icon" onClick={() => delArea(a.id)}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
};

export default VillageLocations;
