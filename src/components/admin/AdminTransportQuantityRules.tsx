import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Trash2, Plus, Edit, Truck } from "lucide-react";
import { motion } from "framer-motion";

interface TransportRule {
  id: string;
  min_qty: number;
  max_qty: number;
  unit_type: string;
  extra_cost: number;
  created_at: string;
}

export default function AdminTransportQuantityRules() {
  const [rules, setRules] = useState<TransportRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editRule, setEditRule] = useState<TransportRule | null>(null);
  const [formMin, setFormMin] = useState(0);
  const [formMax, setFormMax] = useState(10);
  const [formUnit, setFormUnit] = useState("kg");
  const [formCost, setFormCost] = useState(0);

  const fetchRules = async () => {
    setLoading(true);
    const { data } = await supabase.from("transport_quantity_rules").select("*").order("min_qty");
    setRules((data as any[]) || []);
    setLoading(false);
  };

  useEffect(() => { fetchRules(); }, []);

  const openCreate = () => {
    setEditRule(null);
    setFormMin(0); setFormMax(10); setFormUnit("kg"); setFormCost(0);
    setDialogOpen(true);
  };

  const openEdit = (rule: TransportRule) => {
    setEditRule(rule);
    setFormMin(rule.min_qty); setFormMax(rule.max_qty); setFormUnit(rule.unit_type); setFormCost(rule.extra_cost);
    setDialogOpen(true);
  };

  const handleSave = async () => {
    const payload = { min_qty: formMin, max_qty: formMax, unit_type: formUnit, extra_cost: formCost };
    if (editRule) {
      const { error } = await supabase.from("transport_quantity_rules").update(payload).eq("id", editRule.id);
      if (error) { toast.error("Failed to update"); return; }
      toast.success("Rule updated");
    } else {
      const { error } = await supabase.from("transport_quantity_rules").insert(payload);
      if (error) { toast.error("Failed to create"); return; }
      toast.success("Rule created");
    }
    setDialogOpen(false);
    fetchRules();
  };

  const handleDelete = async (id: string) => {
    await supabase.from("transport_quantity_rules").delete().eq("id", id);
    toast.success("Rule deleted");
    fetchRules();
  };

  if (loading) return <div className="flex justify-center py-20"><div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" /></div>;

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-foreground">Quantity-Based Transport Rules</h2>
          <p className="text-sm text-muted-foreground">Extra transport cost based on order weight/volume</p>
        </div>
        <Button onClick={openCreate} className="rounded-xl"><Plus className="h-4 w-4 mr-1" /> Add Rule</Button>
      </div>

      <div className="overflow-x-auto rounded-xl border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/50">
              <th className="px-4 py-3 text-left font-semibold text-foreground">Range</th>
              <th className="px-4 py-3 text-left font-semibold text-foreground">Unit</th>
              <th className="px-4 py-3 text-left font-semibold text-foreground">Extra Cost</th>
              <th className="px-4 py-3 text-right font-semibold text-foreground">Actions</th>
            </tr>
          </thead>
          <tbody>
            {rules.map((r, i) => (
              <motion.tr key={r.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.03 }} className="border-b hover:bg-muted/30 transition-colors">
                <td className="px-4 py-3 text-foreground">{r.min_qty} – {r.max_qty}</td>
                <td className="px-4 py-3 text-muted-foreground">{r.unit_type}</td>
                <td className="px-4 py-3 font-semibold text-foreground">{r.extra_cost.toLocaleString()} RWF</td>
                <td className="px-4 py-3">
                  <div className="flex items-center justify-end gap-1">
                    <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => openEdit(r)}><Edit className="h-4 w-4" /></Button>
                    <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive" onClick={() => handleDelete(r.id)}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                </td>
              </motion.tr>
            ))}
            {rules.length === 0 && (
              <tr><td colSpan={4} className="px-4 py-8 text-center text-muted-foreground">
                <Truck className="mx-auto h-10 w-10 opacity-20 mb-2" />
                No quantity-based transport rules. Only distance-based pricing is used.
              </td></tr>
            )}
          </tbody>
        </table>
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editRule ? "Edit" : "Create"} Transport Rule</DialogTitle><DialogDescription className="sr-only">Set the quantity range, unit type, and extra transport charge.</DialogDescription></DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Min Quantity</Label><Input type="number" value={formMin} onChange={e => setFormMin(Number(e.target.value))} className="mt-1" /></div>
              <div><Label>Max Quantity</Label><Input type="number" value={formMax} onChange={e => setFormMax(Number(e.target.value))} className="mt-1" /></div>
            </div>
            <div>
              <Label>Unit Type</Label>
              <Select value={formUnit} onValueChange={setFormUnit}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="kg">Kilograms (kg)</SelectItem>
                  <SelectItem value="liters">Liters</SelectItem>
                  <SelectItem value="items">Items</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div><Label>Extra Cost (RWF)</Label><Input type="number" value={formCost} onChange={e => setFormCost(Number(e.target.value))} className="mt-1" /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSave}>{editRule ? "Update" : "Create"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
