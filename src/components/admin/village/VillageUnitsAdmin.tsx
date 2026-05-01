import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Trash2, Plus, Pencil, Check, X } from "lucide-react";
import { toast } from "sonner";

interface Unit { id: string; code: string; label: string }

const VillageUnitsAdmin = () => {
  const [units, setUnits] = useState<Unit[]>([]);
  const [code, setCode] = useState("");
  const [label, setLabel] = useState("");
  const [editId, setEditId] = useState<string | null>(null);
  const [editCode, setEditCode] = useState("");
  const [editLabel, setEditLabel] = useState("");

  const load = () =>
    supabase.from("village_units").select("*").order("label").then(({ data }) => setUnits((data as Unit[]) || []));
  useEffect(() => { load(); }, []);

  const add = async () => {
    const c = code.trim().toLowerCase();
    if (!c || !label.trim()) return toast.error("Enter code and label");
    const { error } = await supabase.from("village_units").insert({ code: c, label: label.trim() });
    if (error) return toast.error(error.message);
    setCode(""); setLabel(""); load();
  };
  const startEdit = (u: Unit) => { setEditId(u.id); setEditCode(u.code); setEditLabel(u.label); };
  const saveEdit = async () => {
    if (!editId) return;
    const { error } = await supabase.from("village_units").update({ code: editCode.trim().toLowerCase(), label: editLabel.trim() }).eq("id", editId);
    if (error) return toast.error(error.message);
    setEditId(null); load();
  };
  const del = async (id: string) => {
    if (!confirm("Delete unit? This may break products that use it.")) return;
    const { error } = await supabase.from("village_units").delete().eq("id", id);
    if (error) return toast.error(error.message);
    load();
  };

  return (
    <Card className="p-4">
      <h3 className="font-semibold mb-3">Global Units (kg, L, piece, pack…)</h3>
      <div className="grid md:grid-cols-3 gap-2 mb-4">
        <Input placeholder="Code (e.g. kg)" value={code} onChange={(e) => setCode(e.target.value)} />
        <Input placeholder="Label (e.g. Kilogram)" value={label} onChange={(e) => setLabel(e.target.value)} />
        <Button onClick={add}><Plus className="h-4 w-4 mr-2" /> Add unit</Button>
      </div>
      <div className="space-y-2">
        {units.map((u) => (
          <div key={u.id} className="flex items-center justify-between p-2 border rounded">
            {editId === u.id ? (
              <div className="flex gap-2 flex-1">
                <Input value={editCode} onChange={(e) => setEditCode(e.target.value)} className="w-32" />
                <Input value={editLabel} onChange={(e) => setEditLabel(e.target.value)} />
                <Button size="icon" variant="outline" onClick={saveEdit}><Check className="h-4 w-4" /></Button>
                <Button size="icon" variant="ghost" onClick={() => setEditId(null)}><X className="h-4 w-4" /></Button>
              </div>
            ) : (
              <>
                <div><span className="font-mono text-sm bg-muted px-2 py-0.5 rounded mr-2">{u.code}</span>{u.label}</div>
                <div className="flex gap-1">
                  <Button variant="ghost" size="icon" onClick={() => startEdit(u)}><Pencil className="h-4 w-4" /></Button>
                  <Button variant="ghost" size="icon" onClick={() => del(u.id)}><Trash2 className="h-4 w-4" /></Button>
                </div>
              </>
            )}
          </div>
        ))}
        {units.length === 0 && <p className="text-sm text-muted-foreground">No units yet.</p>}
      </div>
    </Card>
  );
};

export default VillageUnitsAdmin;
