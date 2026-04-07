import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Trash2, Plus, Edit, DollarSign } from "lucide-react";
import { motion } from "framer-motion";

interface RangeEntry { min: number; max: number; value: number }
interface CommissionRule {
  id: string;
  market_id: string | null;
  rule_type: string;
  ranges: RangeEntry[];
  created_at: string;
}

export default function AdminCommissionRules() {
  const [rules, setRules] = useState<CommissionRule[]>([]);
  const [markets, setMarkets] = useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editRule, setEditRule] = useState<CommissionRule | null>(null);

  const [formMarket, setFormMarket] = useState<string>("global");
  const [formType, setFormType] = useState("global_percentage");
  const [formRanges, setFormRanges] = useState<RangeEntry[]>([{ min: 0, max: 0, value: 5 }]);

  const fetchData = async () => {
    setLoading(true);
    const [{ data: r }, { data: m }] = await Promise.all([
      supabase.from("commission_rules").select("*").order("created_at", { ascending: false }),
      supabase.from("markets").select("id, name"),
    ]);
    setRules((r as any[]) || []);
    setMarkets(m || []);
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, []);

  const openCreate = () => {
    setEditRule(null);
    setFormMarket("global");
    setFormType("global_percentage");
    setFormRanges([{ min: 0, max: 0, value: 5 }]);
    setDialogOpen(true);
  };

  const openEdit = (rule: CommissionRule) => {
    setEditRule(rule);
    setFormMarket(rule.market_id || "global");
    setFormType(rule.rule_type);
    setFormRanges(Array.isArray(rule.ranges) && rule.ranges.length > 0 ? rule.ranges : [{ min: 0, max: 0, value: 5 }]);
    setDialogOpen(true);
  };

  const handleSave = async () => {
    const payload = {
      market_id: formMarket === "global" ? null : formMarket,
      rule_type: formType,
      ranges: JSON.parse(JSON.stringify(formRanges)),
    };

    if (editRule) {
      const { error } = await supabase.from("commission_rules").update(payload).eq("id", editRule.id);
      if (error) { toast.error("Failed to update rule"); return; }
      toast.success("Commission rule updated");
    } else {
      const { error } = await supabase.from("commission_rules").insert(payload);
      if (error) { toast.error("Failed to create rule"); return; }
      toast.success("Commission rule created");
    }
    setDialogOpen(false);
    fetchData();
  };

  const handleDelete = async (id: string) => {
    await supabase.from("commission_rules").delete().eq("id", id);
    toast.success("Rule deleted");
    fetchData();
  };

  const updateRange = (idx: number, field: keyof RangeEntry, val: number) => {
    setFormRanges(prev => prev.map((r, i) => i === idx ? { ...r, [field]: val } : r));
  };

  const typeLabels: Record<string, string> = {
    global_percentage: "Global Percentage",
    fixed_by_range: "Fixed Amount by Price Range",
    percentage_by_range: "Percentage by Price Range",
  };

  if (loading) return <div className="flex justify-center py-20"><div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" /></div>;

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-foreground">Commission Rules</h2>
          <p className="text-sm text-muted-foreground">Configure flexible commission strategies per market or globally</p>
        </div>
        <Button onClick={openCreate} className="rounded-xl"><Plus className="h-4 w-4 mr-1" /> Add Rule</Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {rules.map((rule, i) => {
          const marketName = rule.market_id ? markets.find(m => m.id === rule.market_id)?.name || "Unknown" : "Global (All Markets)";
          return (
            <motion.div key={rule.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="rounded-xl border bg-card p-5 shadow-sm">
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <DollarSign className="h-4 w-4 text-primary" />
                    <span className="font-semibold text-foreground">{typeLabels[rule.rule_type] || rule.rule_type}</span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">{marketName}</p>
                </div>
              </div>
              <div className="mt-3 space-y-1">
                {(rule.ranges || []).map((r, ri) => (
                  <div key={ri} className="text-xs text-muted-foreground">
                    {rule.rule_type === "global_percentage" ? (
                      <span>{r.value}% on all products</span>
                    ) : (
                      <span>{r.min.toLocaleString()}–{r.max.toLocaleString()} RWF → {rule.rule_type === "fixed_by_range" ? `${r.value.toLocaleString()} RWF` : `${r.value}%`}</span>
                    )}
                  </div>
                ))}
              </div>
              <div className="mt-3 flex gap-2">
                <Button size="sm" variant="outline" onClick={() => openEdit(rule)} className="flex-1"><Edit className="h-3 w-3 mr-1" /> Edit</Button>
                <Button size="sm" variant="outline" onClick={() => handleDelete(rule.id)} className="text-destructive hover:text-destructive"><Trash2 className="h-3 w-3" /></Button>
              </div>
            </motion.div>
          );
        })}
        {rules.length === 0 && (
          <div className="col-span-full py-12 text-center text-muted-foreground">
            <DollarSign className="mx-auto h-12 w-12 opacity-20 mb-3" />
            <p>No commission rules configured. Using platform fee defaults.</p>
          </div>
        )}
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editRule ? "Edit" : "Create"} Commission Rule</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Market</Label>
              <Select value={formMarket} onValueChange={setFormMarket}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="global">Global (All Markets)</SelectItem>
                  {markets.map(m => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Rule Type</Label>
              <Select value={formType} onValueChange={(v) => {
                setFormType(v);
                if (v === "global_percentage") setFormRanges([{ min: 0, max: 0, value: 5 }]);
              }}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="global_percentage">Global Percentage</SelectItem>
                  <SelectItem value="fixed_by_range">Fixed Amount by Price Range</SelectItem>
                  <SelectItem value="percentage_by_range">Percentage by Price Range</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {formType === "global_percentage" ? (
              <div>
                <Label>Commission Percentage (%)</Label>
                <Input type="number" value={formRanges[0]?.value || 0} onChange={e => setFormRanges([{ min: 0, max: 0, value: Number(e.target.value) }])} className="mt-1" />
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label>Price Ranges</Label>
                  <Button size="sm" variant="outline" onClick={() => setFormRanges(prev => [...prev, { min: 0, max: 0, value: 0 }])}>
                    <Plus className="h-3 w-3 mr-1" /> Add Range
                  </Button>
                </div>
                {formRanges.map((r, ri) => (
                  <div key={ri} className="grid grid-cols-4 gap-2 items-end">
                    <div>
                      <Label className="text-xs">Min (RWF)</Label>
                      <Input type="number" value={r.min} onChange={e => updateRange(ri, "min", Number(e.target.value))} />
                    </div>
                    <div>
                      <Label className="text-xs">Max (RWF)</Label>
                      <Input type="number" value={r.max} onChange={e => updateRange(ri, "max", Number(e.target.value))} />
                    </div>
                    <div>
                      <Label className="text-xs">{formType === "fixed_by_range" ? "Fee (RWF)" : "Fee (%)"}</Label>
                      <Input type="number" value={r.value} onChange={e => updateRange(ri, "value", Number(e.target.value))} />
                    </div>
                    <Button size="icon" variant="ghost" className="h-9 w-9 text-destructive" onClick={() => setFormRanges(prev => prev.filter((_, i) => i !== ri))} disabled={formRanges.length <= 1}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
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
