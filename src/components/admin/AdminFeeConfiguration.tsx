import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { Settings, Save, Plus, Trash2, Edit, DollarSign, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { motion } from "framer-motion";

interface RangeEntry { min: number; max: number; value: number }
interface CommissionRule {
  id: string;
  market_id: string | null;
  rule_type: string;
  ranges: RangeEntry[];
  commission_mode: string | null;
}
interface TransportRule {
  id: string;
  min_qty: number;
  max_qty: number;
  unit_type: string;
  extra_cost: number;
}

const modeLabels: Record<string, string> = {
  buyer: "Buyer Pays",
  seller: "Seller Pays",
  shared: "Shared (Buyer + Seller)",
  embedded: "Embedded in Price",
};

const typeLabels: Record<string, string> = {
  global_percentage: "Global Percentage",
  fixed_by_range: "Fixed Amount by Price Range",
  percentage_by_range: "Percentage by Price Range",
};

export default function AdminFeeConfiguration() {
  const { user } = useAuth();
  const [fees, setFees] = useState({
    id: "",
    transport_fee_per_km: 200,
    agent_commission_percent: 5,
    client_fee_percent: 3,
    seller_fee_percent: 2,
    commission_mode: "buyer",
    commission_seller_share: 0,
    commission_buyer_share: 100,
    delivery_mode: "calculated",
    delivery_base_price: 1500,
    delivery_base_km: 3,
    delivery_extra_per_km: 300,
    min_order_amount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [commRules, setCommRules] = useState<CommissionRule[]>([]);
  const [markets, setMarkets] = useState<{ id: string; name: string }[]>([]);
  const [commDialogOpen, setCommDialogOpen] = useState(false);
  const [editCommRule, setEditCommRule] = useState<CommissionRule | null>(null);
  const [formMarket, setFormMarket] = useState("global");
  const [formType, setFormType] = useState("global_percentage");
  const [formRanges, setFormRanges] = useState<RangeEntry[]>([{ min: 0, max: 0, value: 5 }]);
  const [formCommissionMode, setFormCommissionMode] = useState("inherit");

  const [transportRules, setTransportRules] = useState<TransportRule[]>([]);
  const [transDialogOpen, setTransDialogOpen] = useState(false);
  const [editTransRule, setEditTransRule] = useState<TransportRule | null>(null);
  const [transFormMin, setTransFormMin] = useState(0);
  const [transFormMax, setTransFormMax] = useState(10);
  const [transFormUnit, setTransFormUnit] = useState("kg");
  const [transFormCost, setTransFormCost] = useState(0);

  useEffect(() => {
    const fetchAll = async () => {
      const [{ data: feesData }, { data: rulesData }, { data: mkts }, { data: transData }] = await Promise.all([
        supabase.from("platform_fees").select("*").limit(1).single(),
        supabase.from("commission_rules").select("*").order("created_at", { ascending: false }),
        supabase.from("markets").select("id, name"),
        supabase.from("transport_quantity_rules").select("*").order("min_qty"),
      ]);
      if (feesData) {
        setFees({
          id: feesData.id,
          transport_fee_per_km: feesData.transport_fee_per_km,
          agent_commission_percent: Number(feesData.agent_commission_percent),
          client_fee_percent: Number(feesData.client_fee_percent),
          seller_fee_percent: Number(feesData.seller_fee_percent),
          commission_mode: feesData.commission_mode || "buyer",
          commission_seller_share: Number(feesData.commission_seller_share || 0),
          commission_buyer_share: Number(feesData.commission_buyer_share || 100),
          delivery_mode: feesData.delivery_mode || "calculated",
          delivery_base_price: feesData.delivery_base_price || 1500,
          delivery_base_km: Number(feesData.delivery_base_km || 3),
          delivery_extra_per_km: feesData.delivery_extra_per_km || 300,
          min_order_amount: feesData.min_order_amount || 0,
        });
      }
      setCommRules((rulesData as any[]) || []);
      setMarkets(mkts || []);
      setTransportRules((transData as any[]) || []);
      setLoading(false);
    };
    fetchAll();
  }, []);

  const handleSaveFees = async () => {
    setSaving(true);
    const { error } = await supabase.from("platform_fees").update({
      transport_fee_per_km: fees.transport_fee_per_km,
      agent_commission_percent: fees.agent_commission_percent,
      client_fee_percent: fees.client_fee_percent,
      seller_fee_percent: fees.seller_fee_percent,
      commission_mode: fees.commission_mode,
      commission_seller_share: fees.commission_seller_share,
      commission_buyer_share: fees.commission_buyer_share,
      delivery_mode: fees.delivery_mode,
      delivery_base_price: fees.delivery_base_price,
      delivery_base_km: fees.delivery_base_km,
      delivery_extra_per_km: fees.delivery_extra_per_km,
      min_order_amount: fees.min_order_amount,
    } as any).eq("id", fees.id);
    if (error) toast.error("Failed to update fees");
    else {
      await supabase.from("admin_activity_logs").insert({ admin_id: user!.id, action: "fee_configuration_update", reason: "Updated fees config" });
      toast.success("Fee configuration updated");
    }
    setSaving(false);
  };

  const openCreateComm = () => {
    setEditCommRule(null); setFormMarket("global"); setFormType("global_percentage"); setFormRanges([{ min: 0, max: 0, value: 5 }]); setFormCommissionMode("inherit"); setCommDialogOpen(true);
  };
  const openEditComm = (rule: CommissionRule) => {
    setEditCommRule(rule); setFormMarket(rule.market_id || "global"); setFormType(rule.rule_type);
    setFormRanges(Array.isArray(rule.ranges) && rule.ranges.length > 0 ? rule.ranges : [{ min: 0, max: 0, value: 5 }]);
    setFormCommissionMode(rule.commission_mode || "inherit");
    setCommDialogOpen(true);
  };
  const handleSaveComm = async () => {
    const payload = {
      market_id: formMarket === "global" ? null : formMarket,
      rule_type: formType,
      ranges: JSON.parse(JSON.stringify(formRanges)),
      commission_mode: formCommissionMode === "inherit" ? null : formCommissionMode,
    };
    if (editCommRule) {
      const { error } = await supabase.from("commission_rules").update(payload).eq("id", editCommRule.id);
      if (error) { toast.error("Failed to update rule"); return; }
      toast.success("Commission rule updated");
    } else {
      const { error } = await supabase.from("commission_rules").insert(payload);
      if (error) { toast.error("Failed to create rule"); return; }
      toast.success("Commission rule created");
    }
    setCommDialogOpen(false);
    const { data } = await supabase.from("commission_rules").select("*").order("created_at", { ascending: false });
    setCommRules((data as any[]) || []);
  };
  const handleDeleteComm = async (id: string) => {
    await supabase.from("commission_rules").delete().eq("id", id);
    toast.success("Rule deleted");
    setCommRules(prev => prev.filter(r => r.id !== id));
  };

  const openCreateTrans = () => {
    setEditTransRule(null); setTransFormMin(0); setTransFormMax(10); setTransFormUnit("kg"); setTransFormCost(0); setTransDialogOpen(true);
  };
  const openEditTrans = (rule: TransportRule) => {
    setEditTransRule(rule); setTransFormMin(rule.min_qty); setTransFormMax(rule.max_qty); setTransFormUnit(rule.unit_type); setTransFormCost(rule.extra_cost); setTransDialogOpen(true);
  };
  const handleSaveTrans = async () => {
    const payload = { min_qty: transFormMin, max_qty: transFormMax, unit_type: transFormUnit, extra_cost: transFormCost };
    if (editTransRule) {
      const { error } = await supabase.from("transport_quantity_rules").update(payload).eq("id", editTransRule.id);
      if (error) { toast.error("Failed to update"); return; }
      toast.success("Rule updated");
    } else {
      const { error } = await supabase.from("transport_quantity_rules").insert(payload);
      if (error) { toast.error("Failed to create"); return; }
      toast.success("Rule created");
    }
    setTransDialogOpen(false);
    const { data } = await supabase.from("transport_quantity_rules").select("*").order("min_qty");
    setTransportRules((data as any[]) || []);
  };
  const handleDeleteTrans = async (id: string) => {
    await supabase.from("transport_quantity_rules").delete().eq("id", id);
    toast.success("Rule deleted");
    setTransportRules(prev => prev.filter(r => r.id !== id));
  };

  const updateRange = (idx: number, field: keyof RangeEntry, val: number) => {
    setFormRanges(prev => prev.map((r, i) => i === idx ? { ...r, [field]: val } : r));
  };

  if (loading) return <div className="flex items-center justify-center py-20"><div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" /></div>;

  return (
    <div className="max-w-4xl">
      <div className="mb-6 flex items-center gap-2">
        <Settings className="h-5 w-5 text-primary" />
        <h2 className="text-lg font-semibold text-foreground">Unified Fee Configuration</h2>
      </div>

      <Tabs defaultValue="commission" className="space-y-6">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="commission">Commission & Mode</TabsTrigger>
          <TabsTrigger value="commission_rules">Commission Rules</TabsTrigger>
          <TabsTrigger value="transport">Delivery & Transport</TabsTrigger>
        </TabsList>

        {/* TAB 1: Commission Mode */}
        <TabsContent value="commission" className="space-y-6">
          <div className="rounded-xl border bg-card p-6 space-y-4">
            <h3 className="font-medium text-foreground">Default Commission Mode</h3>
            <p className="text-xs text-muted-foreground">This is the global default. You can override per market in the Commission Rules tab.</p>
            <div>
              <Label>Who pays the platform commission?</Label>
              <Select value={fees.commission_mode} onValueChange={v => {
                const f = { ...fees, commission_mode: v };
                if (v === "seller") { f.commission_seller_share = 100; f.commission_buyer_share = 0; }
                else if (v === "buyer") { f.commission_seller_share = 0; f.commission_buyer_share = 100; }
                else if (v === "shared") { f.commission_seller_share = 50; f.commission_buyer_share = 50; }
                else if (v === "embedded") { f.commission_seller_share = 100; f.commission_buyer_share = 0; }
                setFees(f);
              }}>
                <SelectTrigger className="mt-1 max-w-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="buyer">Buyer pays commission</SelectItem>
                  <SelectItem value="seller">Seller pays commission</SelectItem>
                  <SelectItem value="shared">Shared (buyer + seller)</SelectItem>
                  <SelectItem value="embedded">Embedded in product price</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground mt-1">
                {fees.commission_mode === "seller" && "Commission deducted from seller earnings"}
                {fees.commission_mode === "buyer" && "Commission added to buyer's checkout total"}
                {fees.commission_mode === "shared" && "Commission split between buyer and seller"}
                {fees.commission_mode === "embedded" && "Commission added to displayed product price (buyer_price = seller_price + fee)"}
              </p>
            </div>

            {fees.commission_mode === "shared" && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div><Label>Seller Share (%)</Label><Input type="number" value={fees.commission_seller_share} onChange={e => setFees(f => ({ ...f, commission_seller_share: Number(e.target.value), commission_buyer_share: 100 - Number(e.target.value) }))} className="mt-1" /></div>
                <div><Label>Buyer Share (%)</Label><Input type="number" value={fees.commission_buyer_share} disabled className="mt-1 bg-muted" /></div>
              </div>
            )}

            <div className="rounded-xl border bg-muted/30 p-4 space-y-3">
              <h4 className="font-medium text-foreground text-sm">Commission Distribution</h4>
              <p className="text-xs text-muted-foreground">
                Total commission is calculated based on the active commission mode and rules. It is then split:
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label>Agent Commission (%)</Label>
                  <Input type="number" step="0.1" value={fees.agent_commission_percent} onChange={e => setFees(f => ({ ...f, agent_commission_percent: Number(e.target.value) }))} className="mt-1" />
                  <p className="text-xs text-muted-foreground mt-1">agent_fee = total_commission × {fees.agent_commission_percent}%</p>
                </div>
                <div className="flex flex-col justify-center">
                  <p className="text-xs text-muted-foreground">platform_fee = total_commission − agent_fee</p>
                </div>
              </div>
            </div>

            {fees.commission_mode !== "embedded" && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label>Client Fee (%)</Label>
                  <Input type="number" step="0.1" value={fees.client_fee_percent} onChange={e => setFees(f => ({ ...f, client_fee_percent: Number(e.target.value) }))} className="mt-1" />
                  <p className="text-xs text-muted-foreground mt-1">Applied to buyer side</p>
                </div>
                <div>
                  <Label>Seller Fee (%)</Label>
                  <Input type="number" step="0.1" value={fees.seller_fee_percent} onChange={e => setFees(f => ({ ...f, seller_fee_percent: Number(e.target.value) }))} className="mt-1" />
                  <p className="text-xs text-muted-foreground mt-1">Applied to seller side</p>
                </div>
              </div>
            )}
          </div>

          {fees.commission_mode === "embedded" && (
            <div className="rounded-xl border bg-primary/5 p-4">
              <h4 className="font-medium text-foreground mb-2">Embedded Commission Example</h4>
              <p className="text-xs text-muted-foreground mb-2">Commission is derived from commission rules. Configure rules in the "Commission Rules" tab.</p>
              <div className="text-sm text-muted-foreground space-y-1">
                <p>Seller Price: <strong className="text-foreground">1,000 RWF</strong></p>
                <p>Commission (from rules): <strong className="text-foreground">50 RWF</strong> (example)</p>
                <p>Buyer Sees: <strong className="text-primary">1,050 RWF</strong></p>
                <div className="border-t mt-2 pt-2">
                  <p>Agent Fee ({fees.agent_commission_percent}% of 50): <strong>{Math.round(50 * fees.agent_commission_percent / 100)} RWF</strong></p>
                  <p>Platform Fee: <strong>{50 - Math.round(50 * fees.agent_commission_percent / 100)} RWF</strong></p>
                </div>
              </div>
            </div>
          )}

          <Button onClick={handleSaveFees} disabled={saving} className="rounded-xl">
            <Save className="mr-2 h-4 w-4" />
            {saving ? "Saving..." : "Save Configuration"}
          </Button>
        </TabsContent>

        {/* TAB 2: Commission Rules (per-market or global) */}
        <TabsContent value="commission_rules" className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-medium text-foreground">Commission Rules</h3>
              <p className="text-xs text-muted-foreground">Market-specific or global rules with optional mode override. Priority: Market rule → Global rule → Default fallback.</p>
            </div>
            <Button onClick={openCreateComm} className="rounded-xl"><Plus className="h-4 w-4 mr-1" /> Add Rule</Button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {commRules.map((rule, i) => {
              const marketName = rule.market_id ? markets.find(m => m.id === rule.market_id)?.name || "Unknown" : "Global (All Markets)";
              const effectiveMode = rule.commission_mode || fees.commission_mode;
              return (
                <motion.div key={rule.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="rounded-xl border bg-card p-5 shadow-sm">
                  <div className="flex items-center gap-2">
                    <DollarSign className="h-4 w-4 text-primary" />
                    <span className="font-semibold text-foreground">{typeLabels[rule.rule_type] || rule.rule_type}</span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">{marketName}</p>
                  <div className="mt-1">
                    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium ${rule.commission_mode ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}>
                      {rule.commission_mode ? modeLabels[rule.commission_mode] || rule.commission_mode : `Inherit: ${modeLabels[fees.commission_mode]}`}
                    </span>
                  </div>
                  <div className="mt-3 space-y-1">
                    {(rule.ranges || []).map((r, ri) => (
                      <div key={ri} className="text-xs text-muted-foreground">
                        {rule.rule_type === "global_percentage" ? <span>{r.value}% on all products</span> : <span>{r.min.toLocaleString()}–{r.max.toLocaleString()} → {rule.rule_type === "fixed_by_range" ? `${r.value.toLocaleString()} RWF` : `${r.value}%`}</span>}
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => openEditComm(rule)} className="flex-1"><Edit className="h-3 w-3 mr-1" /> Edit</Button>
                    <Button size="sm" variant="outline" onClick={() => handleDeleteComm(rule.id)} className="text-destructive hover:text-destructive"><Trash2 className="h-3 w-3" /></Button>
                  </div>
                </motion.div>
              );
            })}
            {commRules.length === 0 && (
              <div className="col-span-full py-8 text-center text-muted-foreground">
                <DollarSign className="mx-auto h-10 w-10 opacity-20 mb-2" />
                <p className="text-sm">No commission rules configured.</p>
              </div>
            )}
          </div>
        </TabsContent>

        {/* TAB 3: Delivery & Transport */}
        <TabsContent value="transport" className="space-y-6">
          <div className="rounded-xl border bg-card p-6 space-y-4">
            <h3 className="font-medium text-foreground">Delivery Configuration</h3>
            <div>
              <Label>Delivery Mode</Label>
              <Select value={fees.delivery_mode} onValueChange={v => setFees(f => ({ ...f, delivery_mode: v }))}>
                <SelectTrigger className="mt-1 max-w-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="calculated">System Calculated (by distance)</SelectItem>
                  <SelectItem value="negotiable">Negotiable (paid to driver)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {fees.delivery_mode === "calculated" && (
              <div className="grid gap-4 sm:grid-cols-3">
                <div><Label>Base Price (RWF)</Label><Input type="number" value={fees.delivery_base_price} onChange={e => setFees(f => ({ ...f, delivery_base_price: Number(e.target.value) }))} className="mt-1" /><p className="text-xs text-muted-foreground mt-1">For first {fees.delivery_base_km} km</p></div>
                <div><Label>Base Distance (km)</Label><Input type="number" step="0.5" value={fees.delivery_base_km} onChange={e => setFees(f => ({ ...f, delivery_base_km: Number(e.target.value) }))} className="mt-1" /></div>
                <div><Label>Extra per km (RWF)</Label><Input type="number" value={fees.delivery_extra_per_km} onChange={e => setFees(f => ({ ...f, delivery_extra_per_km: Number(e.target.value) }))} className="mt-1" /></div>
              </div>
            )}
            <div><Label>Minimum Order Amount (RWF)</Label><Input type="number" value={fees.min_order_amount} onChange={e => setFees(f => ({ ...f, min_order_amount: Number(e.target.value) }))} className="mt-1 max-w-xs" /><p className="text-xs text-muted-foreground mt-1">Set to 0 for no minimum</p></div>
            <Button onClick={handleSaveFees} disabled={saving} className="rounded-xl"><Save className="mr-2 h-4 w-4" />{saving ? "Saving..." : "Save Delivery Config"}</Button>
          </div>

          <div>
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="font-medium text-foreground">Quantity-Based Transport Surcharge</h3>
                <p className="text-xs text-muted-foreground">Extra cost added based on order weight/volume</p>
              </div>
              <Button onClick={openCreateTrans} className="rounded-xl"><Plus className="h-4 w-4 mr-1" /> Add Rule</Button>
            </div>
            <div className="overflow-x-auto rounded-xl border">
              <table className="w-full text-sm">
                <thead><tr className="border-b bg-muted/50">
                  <th className="px-4 py-3 text-left font-semibold text-foreground">Range</th>
                  <th className="px-4 py-3 text-left font-semibold text-foreground">Unit</th>
                  <th className="px-4 py-3 text-left font-semibold text-foreground">Extra Cost</th>
                  <th className="px-4 py-3 text-right font-semibold text-foreground">Actions</th>
                </tr></thead>
                <tbody>
                  {transportRules.map((r) => (
                    <tr key={r.id} className="border-b hover:bg-muted/30">
                      <td className="px-4 py-3 text-foreground">{r.min_qty} – {r.max_qty}</td>
                      <td className="px-4 py-3 text-muted-foreground">{r.unit_type}</td>
                      <td className="px-4 py-3 font-semibold text-foreground">{r.extra_cost.toLocaleString()} RWF</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => openEditTrans(r)}><Edit className="h-4 w-4" /></Button>
                          <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive" onClick={() => handleDeleteTrans(r.id)}><Trash2 className="h-4 w-4" /></Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {transportRules.length === 0 && (
                    <tr><td colSpan={4} className="px-4 py-8 text-center text-muted-foreground"><Truck className="mx-auto h-10 w-10 opacity-20 mb-2" />No quantity rules. Only distance pricing.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </TabsContent>
      </Tabs>

      {/* Commission Rule Dialog — includes commission_mode selector */}
      <Dialog open={commDialogOpen} onOpenChange={setCommDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>{editCommRule ? "Edit" : "Create"} Commission Rule</DialogTitle></DialogHeader>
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
              <Label>Commission Mode</Label>
              <Select value={formCommissionMode} onValueChange={setFormCommissionMode}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="inherit">Inherit Global Default ({modeLabels[fees.commission_mode]})</SelectItem>
                  <SelectItem value="buyer">Buyer Pays Commission</SelectItem>
                  <SelectItem value="seller">Seller Pays Commission</SelectItem>
                  <SelectItem value="shared">Shared (Buyer + Seller)</SelectItem>
                  <SelectItem value="embedded">Embedded in Product Price</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground mt-1">Override the commission mode for this rule, or inherit from global settings.</p>
            </div>
            <div>
              <Label>Calculation Method</Label>
              <Select value={formType} onValueChange={v => { setFormType(v); if (v === "global_percentage") setFormRanges([{ min: 0, max: 0, value: 5 }]); }}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="global_percentage">Global Percentage</SelectItem>
                  <SelectItem value="fixed_by_range">Fixed Amount by Price Range</SelectItem>
                  <SelectItem value="percentage_by_range">Percentage by Price Range</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {formType === "global_percentage" ? (
              <div><Label>Commission Percentage (%)</Label><Input type="number" value={formRanges[0]?.value || 0} onChange={e => setFormRanges([{ min: 0, max: 0, value: Number(e.target.value) }])} className="mt-1" /></div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between"><Label>Price Ranges</Label><Button size="sm" variant="outline" onClick={() => setFormRanges(prev => [...prev, { min: 0, max: 0, value: 0 }])}><Plus className="h-3 w-3 mr-1" /> Add Range</Button></div>
                {formRanges.map((r, ri) => (
                  <div key={ri} className="grid grid-cols-4 gap-2 items-end">
                    <div><Label className="text-xs">Min (RWF)</Label><Input type="number" value={r.min} onChange={e => updateRange(ri, "min", Number(e.target.value))} /></div>
                    <div><Label className="text-xs">Max (RWF)</Label><Input type="number" value={r.max} onChange={e => updateRange(ri, "max", Number(e.target.value))} /></div>
                    <div><Label className="text-xs">{formType === "fixed_by_range" ? "Fee (RWF)" : "Fee (%)"}</Label><Input type="number" value={r.value} onChange={e => updateRange(ri, "value", Number(e.target.value))} /></div>
                    <Button size="icon" variant="ghost" className="h-9 w-9 text-destructive" onClick={() => setFormRanges(prev => prev.filter((_, i) => i !== ri))} disabled={formRanges.length <= 1}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                ))}
              </div>
            )}
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setCommDialogOpen(false)}>Cancel</Button><Button onClick={handleSaveComm}>{editCommRule ? "Update" : "Create"}</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Transport Rule Dialog */}
      <Dialog open={transDialogOpen} onOpenChange={setTransDialogOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editTransRule ? "Edit" : "Create"} Transport Rule</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Min Quantity</Label><Input type="number" value={transFormMin} onChange={e => setTransFormMin(Number(e.target.value))} className="mt-1" /></div>
              <div><Label>Max Quantity</Label><Input type="number" value={transFormMax} onChange={e => setTransFormMax(Number(e.target.value))} className="mt-1" /></div>
            </div>
            <div><Label>Unit Type</Label><Select value={transFormUnit} onValueChange={setTransFormUnit}><SelectTrigger className="mt-1"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="kg">Kilograms (kg)</SelectItem><SelectItem value="liters">Liters</SelectItem><SelectItem value="items">Items</SelectItem></SelectContent></Select></div>
            <div><Label>Extra Cost (RWF)</Label><Input type="number" value={transFormCost} onChange={e => setTransFormCost(Number(e.target.value))} className="mt-1" /></div>
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setTransDialogOpen(false)}>Cancel</Button><Button onClick={handleSaveTrans}>{editTransRule ? "Update" : "Create"}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
