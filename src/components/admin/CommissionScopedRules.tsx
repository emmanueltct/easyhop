import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Plus, Trash2, Edit, Store, User, Layers } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import type { CommissionRule } from "@/hooks/useCommissionCalculator";
import { logCommissionRuleChange } from "@/lib/commission-audit";

interface Market { id: string; name: string; }
interface Seller { id: string; full_name: string | null; email?: string | null; }

const MODES = [
  { value: "buyer", label: "Buyer Pays Commission" },
  { value: "seller", label: "Seller Pays Commission" },
  { value: "shared", label: "Shared Commission" },
  { value: "embedded", label: "Embedded in Product Price" },
];

const METHODS = [
  { value: "global_percentage", label: "Global Percentage" },
  { value: "fixed_range", label: "Fixed Amount by Range" },
  { value: "percentage_range", label: "Percentage by Range" },
];

export default function CommissionScopedRules() {
  const [rules, setRules] = useState<CommissionRule[]>([]);
  const [markets, setMarkets] = useState<Market[]>([]);
  const [sellers, setSellers] = useState<Seller[]>([]);
  const [loading, setLoading] = useState(true);

  // dialog state
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [marketId, setMarketId] = useState<string>("");
  const [sellerId, setSellerId] = useState<string>("__none__");
  const [mode, setMode] = useState("embedded");
  const [method, setMethod] = useState("global_percentage");
  const [ranges, setRanges] = useState<any[]>([{ percentage: 5 }]);

  const load = async () => {
    const { data: r } = await supabase.from("commission_rules").select("*");
    const { data: m } = await supabase.from("markets").select("id, name").order("name");
    const { data: sr } = await supabase.from("user_roles").select("user_id").eq("role", "seller");
    const sellerIds = ((sr as any[]) || []).map(x => x.user_id);
    let sellerRows: Seller[] = [];
    if (sellerIds.length > 0) {
      const { data: profs } = await supabase
        .from("profiles")
        .select("user_id, full_name, email")
        .in("user_id", sellerIds);
      sellerRows = ((profs as any[]) || []).map(p => ({ id: p.user_id, full_name: p.full_name, email: p.email }));
      sellerRows.sort((a, b) => (a.full_name || a.email || "").localeCompare(b.full_name || b.email || ""));
    }
    setRules((r as CommissionRule[]) || []);
    setMarkets((m as Market[]) || []);
    setSellers(sellerRows);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const marketName = (id: string | null) => markets.find(m => m.id === id)?.name || "—";
  const sellerName = (id: string | null) => {
    const s = sellers.find(x => x.id === id);
    return s?.full_name || s?.email || id?.slice(0, 8) || "—";
  };

  const scopedRules = useMemo(() => rules.filter(r => r.market_id), [rules]);

  const resetForm = () => {
    setEditId(null);
    setMarketId(markets[0]?.id || "");
    setSellerId("__none__");
    setMode("embedded");
    setMethod("global_percentage");
    setRanges([{ percentage: 5 }]);
  };

  const openCreate = () => { resetForm(); setOpen(true); };
  const openEdit = (r: CommissionRule) => {
    setEditId(r.id);
    setMarketId(r.market_id || "");
    setSellerId(r.seller_id || "__none__");
    setMode(r.commission_mode || "embedded");
    setMethod(r.rule_type);
    setRanges(Array.isArray(r.ranges) ? r.ranges : [{ percentage: 5 }]);
    setOpen(true);
  };

  const onMethodChange = (m: string) => {
    setMethod(m);
    if (m === "global_percentage") setRanges([{ percentage: 5 }]);
    else if (m === "fixed_range") setRanges([{ min: 0, max: 500, fixed_amount: 20 }, { min: 501, max: 1000, fixed_amount: 50 }]);
    else setRanges([{ min: 0, max: 500, percentage: 5 }, { min: 501, max: 1000, percentage: 8 }]);
  };

  const addRange = () => {
    if (method === "fixed_range") setRanges(p => [...p, { min: 0, max: 1000, fixed_amount: 50 }]);
    else setRanges(p => [...p, { min: 0, max: 1000, percentage: 5 }]);
  };
  const updateRange = (i: number, k: string, v: number) => setRanges(p => p.map((r, idx) => idx === i ? { ...r, [k]: v } : r));
  const removeRange = (i: number) => setRanges(p => p.filter((_, idx) => idx !== i));

  const save = async () => {
    if (!marketId) { toast.error("Select a market"); return; }
    const payload = {
      market_id: marketId,
      seller_id: sellerId === "__none__" ? null : sellerId,
      commission_mode: mode,
      rule_type: method,
      ranges,
    };
    if (editId) {
      const before = rules.find(r => r.id === editId) || null;
      const { error } = await supabase.from("commission_rules").update(payload).eq("id", editId);
      if (error) { toast.error(error.message); return; }
      await logCommissionRuleChange({
        action: "update", ruleId: editId,
        marketId: payload.market_id, sellerId: payload.seller_id,
        before, after: { id: editId, ...payload },
      });
      toast.success("Rule updated");
    } else {
      const { data: created, error } = await supabase.from("commission_rules").insert(payload).select().single();
      if (error) { toast.error(error.message); return; }
      await logCommissionRuleChange({
        action: "create", ruleId: created?.id,
        marketId: payload.market_id, sellerId: payload.seller_id,
        after: created,
      });
      toast.success("Rule created");
    }
    setOpen(false);
    load();
  };

  const remove = async (id: string) => {
    if (!confirm("Delete this commission rule?")) return;
    const before = rules.find(r => r.id === id) || null;
    const { error } = await supabase.from("commission_rules").delete().eq("id", id);
    if (error) { toast.error(error.message); return; }
    await logCommissionRuleChange({
      action: "delete", ruleId: id,
      marketId: before?.market_id, sellerId: before?.seller_id,
      before,
    });
    toast.success("Rule deleted");
    load();
  };

  if (loading) return null;

  return (
    <div className="rounded-xl border bg-card p-6 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="font-medium text-foreground text-base flex items-center gap-2">
            <Layers className="h-4 w-4 text-primary" />
            Market &amp; Seller Overrides
          </h3>
          <p className="text-xs text-muted-foreground">
            Create commission rules for a specific market, or for a specific seller inside a market. Resolution order:
            seller-in-market → market → global.
          </p>
        </div>
        <Button onClick={openCreate} className="rounded-xl"><Plus className="h-4 w-4 mr-1" /> Add Override</Button>
      </div>

      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/50">
              <th className="px-3 py-2 text-left font-semibold">Scope</th>
              <th className="px-3 py-2 text-left font-semibold">Mode</th>
              <th className="px-3 py-2 text-left font-semibold">Method</th>
              <th className="px-3 py-2 text-left font-semibold">Ranges</th>
              <th className="px-3 py-2 text-right font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody>
            {scopedRules.map(r => (
              <tr key={r.id} className="border-b hover:bg-muted/30">
                <td className="px-3 py-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <Badge variant="secondary" className="gap-1"><Store className="h-3 w-3" />{marketName(r.market_id)}</Badge>
                    {r.seller_id && (
                      <Badge variant="outline" className="gap-1"><User className="h-3 w-3" />{sellerName(r.seller_id)}</Badge>
                    )}
                  </div>
                </td>
                <td className="px-3 py-2 text-muted-foreground">{MODES.find(m => m.value === r.commission_mode)?.label || r.commission_mode || "—"}</td>
                <td className="px-3 py-2 text-muted-foreground">{METHODS.find(m => m.value === r.rule_type)?.label || r.rule_type}</td>
                <td className="px-3 py-2 text-xs text-muted-foreground">
                  {r.rule_type === "global_percentage"
                    ? `${(r.ranges?.[0]?.percentage ?? 0)}%`
                    : `${(Array.isArray(r.ranges) ? r.ranges.length : 0)} range(s)`}
                </td>
                <td className="px-3 py-2">
                  <div className="flex items-center justify-end gap-1">
                    <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => openEdit(r)}><Edit className="h-4 w-4" /></Button>
                    <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive" onClick={() => remove(r.id)}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                </td>
              </tr>
            ))}
            {scopedRules.length === 0 && (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                <Layers className="mx-auto h-8 w-8 opacity-20 mb-2" />
                No overrides yet. Global commission applies everywhere.
              </td></tr>
            )}
          </tbody>
        </table>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editId ? "Edit" : "Create"} Commission Override</DialogTitle>
            <DialogDescription>Scope this rule to a market, or to a specific seller inside that market.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label>Market *</Label>
                <Select value={marketId} onValueChange={setMarketId}>
                  <SelectTrigger className="mt-1"><SelectValue placeholder="Select market" /></SelectTrigger>
                  <SelectContent>
                    {markets.map(m => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Seller (optional)</Label>
                <Select value={sellerId} onValueChange={setSellerId}>
                  <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">All sellers in this market</SelectItem>
                    {sellers.map(s => (
                      <SelectItem key={s.id} value={s.id}>{s.full_name || s.email || s.id.slice(0, 8)}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground mt-1">Leave as "All sellers" for a market-wide rule.</p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label>Commission Mode</Label>
                <Select value={mode} onValueChange={setMode}>
                  <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent>{MODES.map(m => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div>
                <Label>Calculation Method</Label>
                <Select value={method} onValueChange={onMethodChange}>
                  <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent>{METHODS.map(m => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>

            <div className="rounded-lg border bg-muted/30 p-3 space-y-2">
              {method === "global_percentage" && (
                <div className="max-w-xs">
                  <Label className="text-xs">Percentage (%)</Label>
                  <Input type="number" step="0.1" value={ranges[0]?.percentage || 0}
                    onChange={e => setRanges([{ percentage: Number(e.target.value) }])} className="mt-1" />
                </div>
              )}
              {method !== "global_percentage" && (
                <>
                  {ranges.map((r, i) => (
                    <div key={i} className="flex gap-2 items-end">
                      <div className="flex-1"><Label className="text-xs">Min</Label><Input type="number" value={r.min || 0} onChange={e => updateRange(i, "min", Number(e.target.value))} className="mt-1" /></div>
                      <div className="flex-1"><Label className="text-xs">Max</Label><Input type="number" value={r.max || 0} onChange={e => updateRange(i, "max", Number(e.target.value))} className="mt-1" /></div>
                      <div className="flex-1">
                        <Label className="text-xs">{method === "fixed_range" ? "Fixed (RWF)" : "%"}</Label>
                        <Input type="number" step="0.1"
                          value={method === "fixed_range" ? (r.fixed_amount || 0) : (r.percentage || 0)}
                          onChange={e => updateRange(i, method === "fixed_range" ? "fixed_amount" : "percentage", Number(e.target.value))}
                          className="mt-1" />
                      </div>
                      <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive shrink-0" onClick={() => removeRange(i)}><Trash2 className="h-4 w-4" /></Button>
                    </div>
                  ))}
                  <Button variant="outline" size="sm" onClick={addRange}><Plus className="h-3 w-3 mr-1" /> Add Range</Button>
                </>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={save}>{editId ? "Update" : "Create"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
