import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Trash2, Plus } from "lucide-react";
import { toast } from "sonner";

const VillageLocations = () => {
  const [districts, setDistricts] = useState<any[]>([]);
  const [sectors, setSectors] = useState<any[]>([]);
  const [areas, setAreas] = useState<any[]>([]);
  const [newDistrict, setNewDistrict] = useState("");
  const [selDistrict, setSelDistrict] = useState("");
  const [newSector, setNewSector] = useState("");
  const [selSector, setSelSector] = useState("");
  const [newArea, setNewArea] = useState("");
  const [newAreaCost, setNewAreaCost] = useState(0);

  const loadDistricts = () => supabase.from("village_districts").select("*").order("name").then(({ data }) => setDistricts(data || []));
  const loadSectors = (d: string) => supabase.from("village_sectors").select("*").eq("district_id", d).order("name").then(({ data }) => setSectors(data || []));
  const loadAreas = (s: string) => supabase.from("village_business_areas").select("*").eq("sector_id", s).order("name").then(({ data }) => setAreas(data || []));

  useEffect(() => { loadDistricts(); }, []);
  useEffect(() => { if (selDistrict) loadSectors(selDistrict); else setSectors([]); setSelSector(""); setAreas([]); }, [selDistrict]);
  useEffect(() => { if (selSector) loadAreas(selSector); else setAreas([]); }, [selSector]);

  const addDistrict = async () => {
    if (!newDistrict.trim()) return;
    const { error } = await supabase.from("village_districts").insert({ name: newDistrict.trim() });
    if (error) return toast.error(error.message);
    setNewDistrict(""); loadDistricts();
  };
  const delDistrict = async (id: string) => {
    if (!confirm("Delete district and all its sectors/areas?")) return;
    await supabase.from("village_districts").delete().eq("id", id);
    loadDistricts();
  };
  const addSector = async () => {
    if (!newSector.trim() || !selDistrict) return;
    const { error } = await supabase.from("village_sectors").insert({ district_id: selDistrict, name: newSector.trim() });
    if (error) return toast.error(error.message);
    setNewSector(""); loadSectors(selDistrict);
  };
  const delSector = async (id: string) => {
    if (!confirm("Delete sector?")) return;
    await supabase.from("village_sectors").delete().eq("id", id);
    loadSectors(selDistrict);
  };
  const addArea = async () => {
    if (!newArea.trim() || !selSector) return;
    const { error } = await supabase.from("village_business_areas").insert({ sector_id: selSector, name: newArea.trim(), transport_cost: newAreaCost });
    if (error) return toast.error(error.message);
    setNewArea(""); setNewAreaCost(0); loadAreas(selSector);
  };
  const delArea = async (id: string) => {
    if (!confirm("Delete area?")) return;
    await supabase.from("village_business_areas").delete().eq("id", id);
    loadAreas(selSector);
  };

  return (
    <div className="grid md:grid-cols-3 gap-4">
      <Card className="p-4">
        <h3 className="font-semibold mb-3">Districts</h3>
        <div className="flex gap-2 mb-3">
          <Input placeholder="New district" value={newDistrict} onChange={(e) => setNewDistrict(e.target.value)} />
          <Button size="icon" onClick={addDistrict}><Plus className="h-4 w-4" /></Button>
        </div>
        {districts.map((d) => (
          <div key={d.id} className={`flex justify-between p-2 rounded cursor-pointer ${selDistrict === d.id ? "bg-accent" : "hover:bg-muted"}`} onClick={() => setSelDistrict(d.id)}>
            <span>{d.name}</span>
            <Button variant="ghost" size="icon" onClick={(e) => { e.stopPropagation(); delDistrict(d.id); }}><Trash2 className="h-4 w-4" /></Button>
          </div>
        ))}
      </Card>

      <Card className="p-4">
        <h3 className="font-semibold mb-3">Sectors {selDistrict && `(${districts.find(d=>d.id===selDistrict)?.name})`}</h3>
        {selDistrict ? <>
          <div className="flex gap-2 mb-3">
            <Input placeholder="New sector" value={newSector} onChange={(e) => setNewSector(e.target.value)} />
            <Button size="icon" onClick={addSector}><Plus className="h-4 w-4" /></Button>
          </div>
          {sectors.map((s) => (
            <div key={s.id} className={`flex justify-between p-2 rounded cursor-pointer ${selSector === s.id ? "bg-accent" : "hover:bg-muted"}`} onClick={() => setSelSector(s.id)}>
              <span>{s.name}</span>
              <Button variant="ghost" size="icon" onClick={(e) => { e.stopPropagation(); delSector(s.id); }}><Trash2 className="h-4 w-4" /></Button>
            </div>
          ))}
        </> : <p className="text-sm text-muted-foreground">Select a district</p>}
      </Card>

      <Card className="p-4">
        <h3 className="font-semibold mb-3">Business Areas</h3>
        {selSector ? <>
          <div className="space-y-2 mb-3">
            <Input placeholder="New area name" value={newArea} onChange={(e) => setNewArea(e.target.value)} />
            <Input type="number" placeholder="Transport cost (RWF)" value={newAreaCost} onChange={(e) => setNewAreaCost(Number(e.target.value))} />
            <Button onClick={addArea} className="w-full"><Plus className="h-4 w-4 mr-2" /> Add</Button>
          </div>
          {areas.map((a) => (
            <div key={a.id} className="flex justify-between p-2 rounded hover:bg-muted">
              <div>
                <div>{a.name}</div>
                <div className="text-xs text-muted-foreground">Transport: {a.transport_cost} RWF</div>
              </div>
              <Button variant="ghost" size="icon" onClick={() => delArea(a.id)}><Trash2 className="h-4 w-4" /></Button>
            </div>
          ))}
        </> : <p className="text-sm text-muted-foreground">Select a sector</p>}
      </Card>
    </div>
  );
};

export default VillageLocations;
