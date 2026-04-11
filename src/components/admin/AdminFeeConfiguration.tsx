import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { Settings, Save, Plus, Trash2, Edit, Truck, Calculator, DollarSign } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { computeCommission, commissionModeLabels, type CommissionRule, type PlatformFeesData } from "@/hooks/useCommissionCalculator";

interface TransportRule {
  id: string;
  min_qty: number;
  max_qty: number;
  unit_type: string;
  extra_cost: number;
}

export default function AdminFeeConfiguration() {
  const { user } = useAuth();
  const [fees, setFees] = useState({
    id: "",
    delivery_mode: "calculated",
    delivery_base_price: 1500,
    delivery_base_km: 3,
    delivery_extra_per_km: 300,
    min_order_amount: 0,
    commission_mode: "buyer",
    client_fee_percent: 3,
    seller_fee_percent: 2,
    agent_commission_percent: 5,
    commission_buyer_share: 100,
    commission_seller_share: 0,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Transport rules
  const [transportRules, setTransportRules] = useState<TransportRule[]>([]);
  const [transDialogOpen, setTransDialogOpen] = useState(false);
  const [editTransRule, setEditTransRule] = useState<TransportRule | null>(null);
  const [transFormMin, setTransFormMin] = useState(0);
  const [transFormMax, setTransFormMax] = useState(10);
  const [transFormUnit, setTransFormUnit] = useState("kg");
  const [transFormCost, setTransFormCost] = useState(0);

  // Commission rules
  const [commissionRules, setCommissionRules] = useState<CommissionRule[]>([]);
  const [markets, setMarkets] = useState<{ id: string; name: string }[]>([]);
  const [ruleDialogOpen, setRuleDialogOpen] = useState(false);
  const [editRule, setEditRule] = useState<CommissionRule | null>(null);
  const [ruleMarketId, setRuleMarketId] = useState<string>("global");
  const [ruleMode, setRuleMode] = useState("buyer");
  const [ruleType, setRuleType] = useState("global_percentage");
  const [ruleRanges, setRuleRanges] = useState<any[]>([{ percentage: 5 }]);

  // Preview calculator
  const [previewPrice, setPreviewPrice] = useState(1000);
  const [previewMarket, setPreviewMarket] = useState("global");

  useEffect(() => {
    const fetchAll = async () => {
      const [{ data: feesData }, { data: transData }, { data: rulesData }, { data: mkts }] = await Promise.all([
        supabase.from("platform_fees").select("*").limit(1).single(),
        supabase.from("transport_quantity_rules").select("*").order("min_qty"),
        supabase.from("commission_rules").select("*"),
        supabase.from("markets").select("id, name"),
      ]);
      if (feesData) {
        setFees({
          id: feesData.id,
          delivery_mode: feesData.delivery_mode || "calculated",
          delivery_base_price: feesData.delivery_base_price || 1500,
          delivery_base_km: Number(feesData.delivery_base_km || 3),
          delivery_extra_per_km: feesData.delivery_extra_per_km || 300,
          min_order_amount: feesData.min_order_amount || 0,
          commission_mode: feesData.commission_mode || "buyer",
          client_fee_percent: Number(feesData.client_fee_percent || 3),
          seller_fee_percent: Number(feesData.seller_fee_percent || 2),
          agent_commission_percent: Number(feesData.agent_commission_percent || 5),
          commission_buyer_share: Number(feesData.commission_buyer_share || 100),
          commission_seller_share: Number(feesData.commission_seller_share || 0),
        });
      }
      setTransportRules((transData as any[]) || []);
      setCommissionRules((rulesData as CommissionRule[]) || []);
      setMarkets((mkts as any[]) || []);
      setLoading(false);
    };
    fetchAll();
  }, []);

  // Save platform fees (delivery + commission defaults)
  const handleSaveFees = async () => {
    setSaving(true);
    const { error } = await supabase.from("platform_fees").update({
      delivery_mode: fees.delivery_mode,
      delivery_base_price: fees.delivery_base_price,
      delivery_base_km: fees.delivery_base_km,
      delivery_extra_per_km: fees.delivery_extra_per_km,
      min_order_amount: fees.min_order_amount,
      commission_mode: fees.commission_mode,
      client_fee_percent: fees.client_fee_percent,
      seller_fee_percent: fees.seller_fee_percent,
      agent_commission_percent: fees.agent_commission_percent,
      commission_buyer_share: fees.commission_buyer_share,
      commission_seller_share: fees.commission_seller_share,
    } as any).eq("id", fees.id);
    if (error) toast.error("Failed to update fees");
    else {
      await supabase.from("admin_activity_logs").insert({ admin_id: user!.id, action: "fee_configuration_update", reason: "Updated fees & commission config" });
      toast.success("Configuration updated");
    }
    setSaving(false);
  };

  // Transport CRUD
  const openCreateTrans = () => { setEditTransRule(null); setTransFormMin(0); setTransFormMax(10); setTransFormUnit("kg"); setTransFormCost(0); setTransDialogOpen(true); };
  const openEditTrans = (rule: TransportRule) => { setEditTransRule(rule); setTransFormMin(rule.min_qty); setTransFormMax(rule.max_qty); setTransFormUnit(rule.unit_type); setTransFormCost(rule.extra_cost); setTransDialogOpen(true); };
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

  // Commission rule CRUD
  const openCreateRule = () => {
    setEditRule(null); setRuleMarketId("global"); setRuleMode("buyer"); setRuleType("global_percentage"); setRuleRanges([{ percentage: 5 }]); setRuleDialogOpen(true);
  };
  const openEditRule = (rule: CommissionRule) => {
    setEditRule(rule);
    setRuleMarketId(rule.market_id || "global");
    setRuleMode(rule.commission_mode || "buyer");
    setRuleType(rule.rule_type);
    setRuleRanges(Array.isArray(rule.ranges) ? rule.ranges : [{ percentage: 5 }]);
    setRuleDialogOpen(true);
  };
  const handleSaveRule = async () => {
    const payload = {
      market_id: ruleMarketId === "global" ? null : ruleMarketId,
      commission_mode: ruleMode,
      rule_type: ruleType,
      ranges: ruleRanges,
    };
    if (editRule) {
      const { error } = await supabase.from("commission_rules").update(payload).eq("id", editRule.id);
      if (error) { toast.error("Failed to update"); return; }
      toast.success("Commission rule updated");
    } else {
      const { error } = await supabase.from("commission_rules").insert(payload);
      if (error) { toast.error("Failed to create"); return; }
      toast.success("Commission rule created");
    }
    setRuleDialogOpen(false);
    const { data } = await supabase.from("commission_rules").select("*");
    setCommissionRules((data as CommissionRule[]) || []);
  };
  const handleDeleteRule = async (id: string) => {
    await supabase.from("commission_rules").delete().eq("id", id);
    toast.success("Rule deleted");
    setCommissionRules(prev => prev.filter(r => r.id !== id));
  };

  // Range helpers
  const addRange = () => {
    if (ruleType === "global_percentage") {
      setRuleRanges([{ percentage: 5 }]);
    } else if (ruleType === "fixed_range") {
      setRuleRanges(prev => [...prev, { min: 0, max: 1000, fixed_amount: 50 }]);
    } else {
      setRuleRanges(prev => [...prev, { min: 0, max: 1000, percentage: 5 }]);
    }
  };
  const updateRange = (idx: number, field: string, value: number) => {
    setRuleRanges(prev => prev.map((r, i) => i === idx ? { ...r, [field]: value } : r));
  };
  const removeRange = (idx: number) => {
    setRuleRanges(prev => prev.filter((_, i) => i !== idx));
  };

  // Preview calculation
  const getPreview = () => {
    const feesData: PlatformFeesData = {
      commission_mode: fees.commission_mode,
      client_fee_percent: fees.client_fee_percent,
      seller_fee_percent: fees.seller_fee_percent,
      agent_commission_percent: fees.agent_commission_percent,
      commission_buyer_share: fees.commission_buyer_share,
      commission_seller_share: fees.commission_seller_share,
    };
    const marketId = previewMarket === "global" ? undefined : previewMarket;
    return computeCommission(feesData, commissionRules, previewPrice, marketId);
  };

  // Init ranges when ruleType changes
  useEffect(() => {
    if (!editRule) {
      if (ruleType === "global_percentage") setRuleRanges([{ percentage: 5 }]);
      else if (ruleType === "fixed_range") setRuleRanges([{ min: 0, max: 500, fixed_amount: 20 }, { min: 501, max: 1000, fixed_amount: 50 }]);
      else setRuleRanges([{ min: 0, max: 500, percentage: 5 }, { min: 501, max: 1000, percentage: 8 }]);
    }
  }, [ruleType, editRule]);

  if (loading) return <div className="flex items-center justify-center py-20"><div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" /></div>;

  const preview = getPreview();

  return (
    <div className="max-w-5xl">
      <div className="mb-6 flex items-center gap-2">
        <Settings className="h-5 w-5 text-primary" />
        <h2 className="text-lg font-semibold text-foreground">Fees & Commission Configuration</h2>
      </div>

      <Tabs defaultValue="commission" className="space-y-6">
        <TabsList>
          <TabsTrigger value="commission"><DollarSign className="h-4 w-4 mr-1" /> Commission & Modes</TabsTrigger>
          <TabsTrigger value="delivery"><Truck className="h-4 w-4 mr-1" /> Delivery & Transport</TabsTrigger>
        </TabsList>

        {/* COMMISSION TAB */}
        <TabsContent value="commission" className="space-y-6">
          {/* Global Defaults */}
          <div className="rounded-xl border bg-card p-6 space-y-4">
            <h3 className="font-medium text-foreground">Global Commission Defaults</h3>
            <p className="text-xs text-muted-foreground">These apply when no market-specific rule exists.</p>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <Label>Default Commission Mode</Label>
                <Select value={fees.commission_mode} onValueChange={v => setFees(f => ({ ...f, commission_mode: v }))}>
                  <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="buyer">Buyer Pays Commission</SelectItem>
                    <SelectItem value="seller">Seller Pays Commission</SelectItem>
                    <SelectItem value="shared">Shared Commission</SelectItem>
                    <SelectItem value="embedded">Embedded in Product Price</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Client Fee %</Label>
                <Input type="number" step="0.1" value={fees.client_fee_percent} onChange={e => setFees(f => ({ ...f, client_fee_percent: Number(e.target.value) }))} className="mt-1" />
              </div>
              <div>
                <Label>Seller Fee %</Label>
                <Input type="number" step="0.1" value={fees.seller_fee_percent} onChange={e => setFees(f => ({ ...f, seller_fee_percent: Number(e.target.value) }))} className="mt-1" />
              </div>
              <div>
                <Label>Agent Commission %</Label>
                <Input type="number" step="0.1" value={fees.agent_commission_percent} onChange={e => setFees(f => ({ ...f, agent_commission_percent: Number(e.target.value) }))} className="mt-1" />
                <p className="text-xs text-muted-foreground mt-1">% of total commission → agent. Rest → platform.</p>
              </div>
              {fees.commission_mode === "shared" && (
                <>
                  <div>
                    <Label>Buyer Share %</Label>
                    <Input type="number" step="1" value={fees.commission_buyer_share} onChange={e => setFees(f => ({ ...f, commission_buyer_share: Number(e.target.value), commission_seller_share: 100 - Number(e.target.value) }))} className="mt-1" />
                  </div>
                  <div>
                    <Label>Seller Share %</Label>
                    <Input type="number" step="1" value={fees.commission_seller_share} onChange={e => setFees(f => ({ ...f, commission_seller_share: Number(e.target.value), commission_buyer_share: 100 - Number(e.target.value) }))} className="mt-1" />
                  </div>
                </>
              )}
            </div>
            <div><Label>Minimum Order Amount (RWF)</Label><Input type="number" value={fees.min_order_amount} onChange={e => setFees(f => ({ ...f, min_order_amount: Number(e.target.value) }))} className="mt-1 max-w-xs" /></div>
            <Button onClick={handleSaveFees} disabled={saving} className="rounded-xl"><Save className="mr-2 h-4 w-4" />{saving ? "Saving..." : "Save Configuration"}</Button>
          </div>

          {/* Market-Specific Commission Rules */}
          <div>
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="font-medium text-foreground">Commission Rules (Per Market Override)</h3>
                <p className="text-xs text-muted-foreground">Override global defaults for specific markets. Global rules apply to all markets without a specific override.</p>
              </div>
              <Button onClick={openCreateRule} className="rounded-xl"><Plus className="h-4 w-4 mr-1" /> Add Rule</Button>
            </div>
            <div className="overflow-x-auto rounded-xl border">
              <table className="w-full text-sm">
                <thead><tr className="border-b bg-muted/50">
                  <th className="px-4 py-3 text-left font-semibold text-foreground">Scope</th>
                  <th className="px-4 py-3 text-left font-semibold text-foreground">Mode</th>
                  <th className="px-4 py-3 text-left font-semibold text-foreground">Method</th>
                  <th className="px-4 py-3 text-left font-semibold text-foreground">Detail</th>
                  <th className="px-4 py-3 text-right font-semibold text-foreground">Actions</th>
                </tr></thead>
                <tbody>
                  {commissionRules.map(r => (
                    <tr key={r.id} className="border-b hover:bg-muted/30">
                      <td className="px-4 py-3 text-foreground">{r.market_id ? markets.find(m => m.id === r.market_id)?.name || r.market_id.slice(0,8) : "🌐 Global"}</td>
                      <td className="px-4 py-3 text-foreground">{commissionModeLabels[r.commission_mode || ""] || r.commission_mode}</td>
                      <td className="px-4 py-3 text-muted-foreground">{r.rule_type === "global_percentage" ? "Global %" : r.rule_type === "fixed_range" ? "Fixed Range" : "% Range"}</td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {r.rule_type === "global_percentage" && Array.isArray(r.ranges) && r.ranges[0] && `${r.ranges[0].percentage}%`}
                        {r.rule_type !== "global_percentage" && Array.isArray(r.ranges) && `${r.ranges.length} range(s)`}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => openEditRule(r)}><Edit className="h-4 w-4" /></Button>
                          <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive" onClick={() => handleDeleteRule(r.id)}><Trash2 className="h-4 w-4" /></Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {commissionRules.length === 0 && (
                    <tr><td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">No rules. Using global defaults from platform fees.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Commission Calculator Preview */}
          <div className="rounded-xl border bg-card p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Calculator className="h-5 w-5 text-primary" />
              <h3 className="font-medium text-foreground">Commission Calculator (Preview)</h3>
            </div>
            <p className="text-xs text-muted-foreground">Test how commission will be calculated for an order.</p>
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <Label>Order Amount (RWF)</Label>
                <Input type="number" value={previewPrice} onChange={e => setPreviewPrice(Number(e.target.value))} className="mt-1" />
              </div>
              <div>
                <Label>Market</Label>
                <Select value={previewMarket} onValueChange={setPreviewMarket}>
                  <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="global">Global (no market override)</SelectItem>
                    {markets.map(m => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 mt-2">
              <div className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">Commission Mode</p>
                <p className="font-semibold text-foreground">{commissionModeLabels[preview.commissionMode] || preview.commissionMode}</p>
              </div>
              <div className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">Calculation Method</p>
                <p className="font-semibold text-foreground">{preview.calculationMethod === "global_percentage" ? "Global %" : preview.calculationMethod === "fixed_range" ? "Fixed Range" : "% Range"}</p>
              </div>
              <div className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">Total Commission</p>
                <p className="font-bold text-primary">{preview.totalCommission.toLocaleString()} RWF</p>
              </div>
              <div className="rounded-lg border p-3 bg-primary/5">
                <p className="text-xs text-muted-foreground">Buyer Pays</p>
                <p className="font-bold text-foreground">{preview.buyerPays.toLocaleString()} RWF</p>
              </div>
              <div className="rounded-lg border p-3 bg-primary/5">
                <p className="text-xs text-muted-foreground">Seller Receives</p>
                <p className="font-bold text-foreground">{preview.sellerReceives.toLocaleString()} RWF</p>
              </div>
              <div className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">Agent ({preview.agentPercentage}%)</p>
                <p className="font-semibold text-foreground">{preview.agentCommission.toLocaleString()} RWF</p>
              </div>
              <div className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">Platform Fee</p>
                <p className="font-semibold text-foreground">{preview.platformFee.toLocaleString()} RWF</p>
              </div>
            </div>
          </div>
        </TabsContent>

        {/* DELIVERY TAB */}
        <TabsContent value="delivery" className="space-y-6">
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
            <Button onClick={handleSaveFees} disabled={saving} className="rounded-xl"><Save className="mr-2 h-4 w-4" />{saving ? "Saving..." : "Save Delivery Config"}</Button>
          </div>

          {/* Transport Quantity Rules */}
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
                    <tr><td colSpan={4} className="px-4 py-8 text-center text-muted-foreground"><Truck className="mx-auto h-10 w-10 opacity-20 mb-2" />No quantity rules.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </TabsContent>
      </Tabs>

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

      {/* Commission Rule Dialog */}
      <Dialog open={ruleDialogOpen} onOpenChange={setRuleDialogOpen}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{editRule ? "Edit" : "Create"} Commission Rule</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Scope</Label>
              <Select value={ruleMarketId} onValueChange={setRuleMarketId}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="global">🌐 Global (all markets)</SelectItem>
                  {markets.map(m => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Commission Mode</Label>
              <Select value={ruleMode} onValueChange={setRuleMode}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="buyer">Buyer Pays Commission</SelectItem>
                  <SelectItem value="seller">Seller Pays Commission</SelectItem>
                  <SelectItem value="shared">Shared Commission</SelectItem>
                  <SelectItem value="embedded">Embedded in Product Price</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Calculation Method</Label>
              <Select value={ruleType} onValueChange={v => { setRuleType(v); setEditRule(null); }}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="global_percentage">Global Percentage</SelectItem>
                  <SelectItem value="fixed_range">Fixed Amount by Price Range</SelectItem>
                  <SelectItem value="percentage_range">Percentage by Price Range</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Ranges editor */}
            <div className="space-y-3">
              <Label>Ranges / Values</Label>
              {ruleType === "global_percentage" && ruleRanges.length > 0 && (
                <div>
                  <Label className="text-xs">Commission Percentage</Label>
                  <Input type="number" step="0.1" value={ruleRanges[0]?.percentage || 0} onChange={e => updateRange(0, "percentage", Number(e.target.value))} className="mt-1 max-w-[200px]" />
                </div>
              )}
              {ruleType === "fixed_range" && ruleRanges.map((r, i) => (
                <div key={i} className="flex gap-2 items-end">
                  <div className="flex-1"><Label className="text-xs">Min</Label><Input type="number" value={r.min || 0} onChange={e => updateRange(i, "min", Number(e.target.value))} className="mt-1" /></div>
                  <div className="flex-1"><Label className="text-xs">Max</Label><Input type="number" value={r.max || 0} onChange={e => updateRange(i, "max", Number(e.target.value))} className="mt-1" /></div>
                  <div className="flex-1"><Label className="text-xs">Fixed (RWF)</Label><Input type="number" value={r.fixed_amount || 0} onChange={e => updateRange(i, "fixed_amount", Number(e.target.value))} className="mt-1" /></div>
                  <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive shrink-0" onClick={() => removeRange(i)}><Trash2 className="h-4 w-4" /></Button>
                </div>
              ))}
              {ruleType === "percentage_range" && ruleRanges.map((r, i) => (
                <div key={i} className="flex gap-2 items-end">
                  <div className="flex-1"><Label className="text-xs">Min</Label><Input type="number" value={r.min || 0} onChange={e => updateRange(i, "min", Number(e.target.value))} className="mt-1" /></div>
                  <div className="flex-1"><Label className="text-xs">Max</Label><Input type="number" value={r.max || 0} onChange={e => updateRange(i, "max", Number(e.target.value))} className="mt-1" /></div>
                  <div className="flex-1"><Label className="text-xs">%</Label><Input type="number" step="0.1" value={r.percentage || 0} onChange={e => updateRange(i, "percentage", Number(e.target.value))} className="mt-1" /></div>
                  <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive shrink-0" onClick={() => removeRange(i)}><Trash2 className="h-4 w-4" /></Button>
                </div>
              ))}
              {ruleType !== "global_percentage" && (
                <Button variant="outline" size="sm" onClick={addRange}><Plus className="h-3 w-3 mr-1" /> Add Range</Button>
              )}
            </div>
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setRuleDialogOpen(false)}>Cancel</Button><Button onClick={handleSaveRule}>{editRule ? "Update" : "Create"}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
