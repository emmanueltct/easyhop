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
import CommissionScopedRules from "@/components/admin/CommissionScopedRules";
import CommissionAuditHistory from "@/components/admin/CommissionAuditHistory";
import CommissionRuleSimulator from "@/components/admin/CommissionRuleSimulator";
import AdminCommissionReconciliation from "@/components/admin/AdminCommissionReconciliation";
import { logCommissionRuleChange } from "@/lib/commission-audit";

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
    free_delivery_threshold: 0,
    commission_mode: "buyer",
    client_fee_percent: 3,
    seller_fee_percent: 2,
    agent_commission_percent: 5,
    commission_buyer_share: 100,
    commission_seller_share: 0,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Calculation method & ranges (unified into global defaults)
  const [calcMethod, setCalcMethod] = useState("global_percentage");
  const [calcRanges, setCalcRanges] = useState<any[]>([{ percentage: 5 }]);
  const [globalRuleId, setGlobalRuleId] = useState<string | null>(null);

  // Transport rules
  const [transportRules, setTransportRules] = useState<TransportRule[]>([]);
  const [transDialogOpen, setTransDialogOpen] = useState(false);
  const [editTransRule, setEditTransRule] = useState<TransportRule | null>(null);
  const [transFormMin, setTransFormMin] = useState(0);
  const [transFormMax, setTransFormMax] = useState(10);
  const [transFormUnit, setTransFormUnit] = useState("kg");
  const [transFormCost, setTransFormCost] = useState(0);

  // Markets for preview
  const [markets, setMarkets] = useState<{ id: string; name: string }[]>([]);

  // Preview calculator
  const [previewPrice, setPreviewPrice] = useState(1000);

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
          free_delivery_threshold: Number((feesData as any).free_delivery_threshold || 0),
          commission_mode: feesData.commission_mode || "buyer",
          client_fee_percent: Number(feesData.client_fee_percent || 3),
          seller_fee_percent: Number(feesData.seller_fee_percent || 2),
          agent_commission_percent: Number(feesData.agent_commission_percent || 5),
          commission_buyer_share: Number(feesData.commission_buyer_share || 100),
          commission_seller_share: Number(feesData.commission_seller_share || 0),
        });
      }
      setTransportRules((transData as any[]) || []);
      setMarkets((mkts as any[]) || []);

      // Load global commission rule (market_id IS NULL AND seller_id IS NULL) — use the first one
      const globalRules = ((rulesData as CommissionRule[]) || []).filter(r => !r.market_id && !r.seller_id);
      if (globalRules.length > 0) {
        const gr = globalRules[0];
        setGlobalRuleId(gr.id);
        setCalcMethod(gr.rule_type || "global_percentage");
        setCalcRanges(Array.isArray(gr.ranges) ? gr.ranges : [{ percentage: 5 }]);
      }
      setLoading(false);
    };
    fetchAll();
  }, []);

  // Save everything: platform_fees + upsert global commission_rule
  const handleSaveAll = async () => {
    setSaving(true);
    try {
      // Sync client_fee_percent + seller_fee_percent from the rule's effective percentage
      // This ensures the fallback values always match the configured rule
      let syncedClientFee = fees.client_fee_percent;
      let syncedSellerFee = fees.seller_fee_percent;
      if (calcMethod === "global_percentage" && calcRanges[0]?.percentage !== undefined) {
        const rulePct = Number(calcRanges[0].percentage);
        syncedClientFee = rulePct;
        syncedSellerFee = 0;
      }

      // 1. Update platform_fees
      const { error: feeErr } = await supabase.from("platform_fees").update({
        delivery_mode: fees.delivery_mode,
        delivery_base_price: fees.delivery_base_price,
        delivery_base_km: fees.delivery_base_km,
        delivery_extra_per_km: fees.delivery_extra_per_km,
        min_order_amount: fees.min_order_amount,
        free_delivery_threshold: fees.free_delivery_threshold,
        commission_mode: fees.commission_mode,
        client_fee_percent: syncedClientFee,
        seller_fee_percent: syncedSellerFee,
        agent_commission_percent: fees.agent_commission_percent,
        commission_buyer_share: fees.commission_buyer_share,
        commission_seller_share: fees.commission_seller_share,
      } as any).eq("id", fees.id);
      if (feeErr) throw feeErr;

      // 2. Upsert global commission rule
      const rulePayload = {
        market_id: null as string | null,
        commission_mode: fees.commission_mode,
        rule_type: calcMethod,
        ranges: calcRanges,
      };

      const priorGlobal = globalRuleId ? { id: globalRuleId } : null;
      if (globalRuleId) {
        // Delete previous global rule(s) — scoped to global (no market, no seller)
        await supabase.from("commission_rules").delete().is("market_id", null).is("seller_id", null);
        const { data: newRule, error: ruleErr } = await supabase.from("commission_rules").insert(rulePayload).select().single();
        if (ruleErr) throw ruleErr;
        setGlobalRuleId(newRule.id);
        await logCommissionRuleChange({
          action: "update", ruleId: newRule.id,
          before: priorGlobal, after: newRule,
          note: "Global commission rule updated via fee configuration",
        });
      } else {
        const { data: newRule, error: ruleErr } = await supabase.from("commission_rules").insert(rulePayload).select().single();
        if (ruleErr) throw ruleErr;
        setGlobalRuleId(newRule.id);
        await logCommissionRuleChange({
          action: "create", ruleId: newRule.id,
          after: newRule,
          note: "Initial global commission rule created",
        });
      }

      await supabase.from("admin_activity_logs").insert({ admin_id: user!.id, action: "fee_configuration_update", reason: "Updated fees & commission config" });
      toast.success("Commission configuration saved successfully");
    } catch (err: any) {
      toast.error("Failed to save: " + (err.message || "Unknown error"));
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

  // Range helpers
  const addRange = () => {
    if (calcMethod === "fixed_range") {
      setCalcRanges(prev => [...prev, { min: 0, max: 1000, fixed_amount: 50 }]);
    } else {
      setCalcRanges(prev => [...prev, { min: 0, max: 1000, percentage: 5 }]);
    }
  };
  const updateRange = (idx: number, field: string, value: number) => {
    setCalcRanges(prev => prev.map((r, i) => i === idx ? { ...r, [field]: value } : r));
  };
  const removeRange = (idx: number) => {
    setCalcRanges(prev => prev.filter((_, i) => i !== idx));
  };

  // When calc method changes, reset ranges
  const handleCalcMethodChange = (method: string) => {
    setCalcMethod(method);
    if (method === "global_percentage") {
      setCalcRanges([{ percentage: fees.client_fee_percent + fees.seller_fee_percent }]);
    } else if (method === "fixed_range") {
      setCalcRanges([{ min: 0, max: 500, fixed_amount: 20 }, { min: 501, max: 1000, fixed_amount: 50 }]);
    } else {
      setCalcRanges([{ min: 0, max: 500, percentage: 5 }, { min: 501, max: 1000, percentage: 8 }]);
    }
  };

  // Build preview
  const getPreview = () => {
    const feesData: PlatformFeesData = {
      commission_mode: fees.commission_mode,
      client_fee_percent: fees.client_fee_percent,
      seller_fee_percent: fees.seller_fee_percent,
      agent_commission_percent: fees.agent_commission_percent,
      commission_buyer_share: fees.commission_buyer_share,
      commission_seller_share: fees.commission_seller_share,
    };
    // Build a temporary rule from current form state
    const currentRule: CommissionRule = {
      id: "preview",
      market_id: null,
      seller_id: null,
      commission_mode: fees.commission_mode,
      rule_type: calcMethod,
      ranges: calcRanges,
    };
    // For embedded/seller modes, treat previewPrice as a single product unit price
    const perItemData = (fees.commission_mode === "embedded" || fees.commission_mode === "seller")
      ? [{ unitPrice: previewPrice, quantity: 1 }]
      : undefined;
    return computeCommission(feesData, [currentRule], previewPrice, undefined, perItemData);
  };

  if (loading) return <div className="flex items-center justify-center py-20"><div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" /></div>;

  const preview = getPreview();
  const methodLabel = calcMethod === "global_percentage" ? "Global Percentage" : calcMethod === "fixed_range" ? (fees.commission_mode === "embedded" || fees.commission_mode === "seller" ? "Fixed Amount by Product Price Range" : "Fixed Amount by Order Range") : (fees.commission_mode === "embedded" || fees.commission_mode === "seller" ? "Percentage by Product Price Range" : "Percentage by Order Range");

  return (
    <div className="max-w-5xl">
      <div className="mb-6 flex items-center gap-2">
        <Settings className="h-5 w-5 text-primary" />
        <h2 className="text-lg font-semibold text-foreground">Fees & Commission Configuration</h2>
      </div>

      <Tabs defaultValue="commission" className="space-y-6">
        <TabsList>
          <TabsTrigger value="commission"><DollarSign className="h-4 w-4 mr-1" /> Commission</TabsTrigger>
          <TabsTrigger value="delivery"><Truck className="h-4 w-4 mr-1" /> Delivery & Transport</TabsTrigger>
        </TabsList>

        {/* COMMISSION TAB — UNIFIED */}
        <TabsContent value="commission" className="space-y-6">
          <div className="rounded-xl border bg-card p-6 space-y-6">
            <div>
              <h3 className="font-medium text-foreground text-base">Global Commission Configuration</h3>
              <p className="text-xs text-muted-foreground">Configure commission mode, calculation method, and distribution. This applies to all orders.</p>
            </div>

            {/* Row 1: Mode + Method */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label>Commission Mode</Label>
                <Select value={fees.commission_mode} onValueChange={v => setFees(f => ({ ...f, commission_mode: v }))}>
                  <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="buyer">Buyer Pays Commission</SelectItem>
                    <SelectItem value="seller">Seller Pays Commission</SelectItem>
                    <SelectItem value="shared">Shared Commission</SelectItem>
                    <SelectItem value="embedded">Embedded in Product Price</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground mt-1">
                  {fees.commission_mode === "buyer" && "Commission is added on top of order total — buyer pays extra."}
                  {fees.commission_mode === "seller" && "Commission is deducted from seller earnings."}
                  {fees.commission_mode === "shared" && "Commission is split between buyer (pays extra) and seller (deducted)."}
                  {fees.commission_mode === "embedded" && "Commission is embedded in product price — buyer sees final price, seller receives original."}
                </p>
              </div>
              <div>
                <Label>Calculation Method</Label>
                <Select value={calcMethod} onValueChange={handleCalcMethodChange}>
                  <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="global_percentage">Global Percentage</SelectItem>
                    <SelectItem value="fixed_range">{fees.commission_mode === "embedded" || fees.commission_mode === "seller" ? "Fixed Amount by Product Price Range" : "Fixed Amount by Order Range"}</SelectItem>
                    <SelectItem value="percentage_range">{fees.commission_mode === "embedded" || fees.commission_mode === "seller" ? "Percentage by Product Price Range" : "Percentage by Order Range"}</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground mt-1">
                  {calcMethod === "global_percentage" && "A single percentage applied to every order."}
                  {calcMethod === "fixed_range" && (fees.commission_mode === "embedded" || fees.commission_mode === "seller" ? "Fixed commission amount based on product price brackets." : "Fixed commission amount based on order value brackets.")}
                  {calcMethod === "percentage_range" && (fees.commission_mode === "embedded" || fees.commission_mode === "seller" ? "Different percentage rates based on product price brackets." : "Different percentage rates based on order value brackets.")}
                </p>
              </div>
            </div>

            {/* Row 2: Calculation Method Config */}
            <div className="rounded-lg border bg-muted/30 p-4 space-y-3">
              <h4 className="text-sm font-medium text-foreground">{methodLabel} — Configuration</h4>

              {calcMethod === "global_percentage" && (
                <div className="max-w-xs">
                  <Label className="text-xs">Commission Percentage (%)</Label>
                  <Input
                    type="number" step="0.1"
                    value={calcRanges[0]?.percentage || 0}
                    onChange={e => setCalcRanges([{ percentage: Number(e.target.value) }])}
                    className="mt-1"
                  />
                  <p className="text-xs text-muted-foreground mt-1">
                    Example: Order of {previewPrice.toLocaleString()} RWF × {calcRanges[0]?.percentage || 0}% = {Math.round(previewPrice * (calcRanges[0]?.percentage || 0) / 100).toLocaleString()} RWF commission
                  </p>
                </div>
              )}

              {calcMethod === "fixed_range" && (
                <div className="space-y-2">
                  <p className="text-xs text-muted-foreground">Define fixed commission amounts for order value ranges.</p>
                  {calcRanges.map((r, i) => (
                    <div key={i} className="flex gap-2 items-end">
                      <div className="flex-1"><Label className="text-xs">Min (RWF)</Label><Input type="number" value={r.min || 0} onChange={e => updateRange(i, "min", Number(e.target.value))} className="mt-1" /></div>
                      <div className="flex-1"><Label className="text-xs">Max (RWF)</Label><Input type="number" value={r.max || 0} onChange={e => updateRange(i, "max", Number(e.target.value))} className="mt-1" /></div>
                      <div className="flex-1"><Label className="text-xs">Fixed Amount (RWF)</Label><Input type="number" value={r.fixed_amount || 0} onChange={e => updateRange(i, "fixed_amount", Number(e.target.value))} className="mt-1" /></div>
                      <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive shrink-0" onClick={() => removeRange(i)}><Trash2 className="h-4 w-4" /></Button>
                    </div>
                  ))}
                  <Button variant="outline" size="sm" onClick={addRange}><Plus className="h-3 w-3 mr-1" /> Add Range</Button>
                </div>
              )}

              {calcMethod === "percentage_range" && (
                <div className="space-y-2">
                  <p className="text-xs text-muted-foreground">Define percentage rates for order value ranges.</p>
                  {calcRanges.map((r, i) => (
                    <div key={i} className="flex gap-2 items-end">
                      <div className="flex-1"><Label className="text-xs">Min (RWF)</Label><Input type="number" value={r.min || 0} onChange={e => updateRange(i, "min", Number(e.target.value))} className="mt-1" /></div>
                      <div className="flex-1"><Label className="text-xs">Max (RWF)</Label><Input type="number" value={r.max || 0} onChange={e => updateRange(i, "max", Number(e.target.value))} className="mt-1" /></div>
                      <div className="flex-1"><Label className="text-xs">Percentage (%)</Label><Input type="number" step="0.1" value={r.percentage || 0} onChange={e => updateRange(i, "percentage", Number(e.target.value))} className="mt-1" /></div>
                      <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive shrink-0" onClick={() => removeRange(i)}><Trash2 className="h-4 w-4" /></Button>
                    </div>
                  ))}
                  <Button variant="outline" size="sm" onClick={addRange}><Plus className="h-3 w-3 mr-1" /> Add Range</Button>
                </div>
              )}
            </div>

            {/* Row 3: Distribution */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <Label>Agent Commission %</Label>
                <Input type="number" step="0.1" value={fees.agent_commission_percent} onChange={e => setFees(f => ({ ...f, agent_commission_percent: Number(e.target.value) }))} className="mt-1" />
                <p className="text-xs text-muted-foreground mt-1">% of total commission goes to agent. Rest → platform.</p>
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

            {/* Row 4: Min order */}
            <div className="max-w-xs">
              <Label>Minimum Order Amount (RWF)</Label>
              <Input type="number" value={fees.min_order_amount} onChange={e => setFees(f => ({ ...f, min_order_amount: Number(e.target.value) }))} className="mt-1" />
            </div>

            <Button onClick={handleSaveAll} disabled={saving} className="rounded-xl">
              <Save className="mr-2 h-4 w-4" />{saving ? "Saving..." : "Save Commission Configuration"}
            </Button>
          </div>

          {/* Market & Seller Overrides */}
          <CommissionScopedRules />

          {/* Rule simulator */}
          <CommissionRuleSimulator />

          {/* Reconciliation */}
          <AdminCommissionReconciliation />

          {/* Audit history */}
          <CommissionAuditHistory />




          {/* Commission Calculator Preview */}
          <div className="rounded-xl border bg-card p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Calculator className="h-5 w-5 text-primary" />
              <h3 className="font-medium text-foreground">Commission Calculator (Live Preview)</h3>
            </div>
            <p className="text-xs text-muted-foreground">See how commission will be calculated for a given order amount.</p>
            <div className="max-w-xs">
              <Label>Order Amount (RWF)</Label>
              <Input type="number" value={previewPrice} onChange={e => setPreviewPrice(Number(e.target.value))} className="mt-1" />
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 mt-2">
              <div className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">Mode</p>
                <p className="font-semibold text-foreground text-sm">{commissionModeLabels[preview.commissionMode] || preview.commissionMode}</p>
              </div>
              <div className="rounded-lg border p-3">
                <p className="text-xs text-muted-foreground">Method</p>
                <p className="font-semibold text-foreground text-sm">{preview.calculationMethod === "global_percentage" ? "Global %" : preview.calculationMethod === "fixed_range" ? "Fixed Range" : "% Range"}</p>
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
              <>
                <div className="grid gap-4 sm:grid-cols-3">
                  <div><Label>Base Price (RWF)</Label><Input type="number" value={fees.delivery_base_price} onChange={e => setFees(f => ({ ...f, delivery_base_price: Number(e.target.value) }))} className="mt-1" /><p className="text-xs text-muted-foreground mt-1">For first {fees.delivery_base_km} km</p></div>
                  <div><Label>Base Distance (km)</Label><Input type="number" step="0.5" value={fees.delivery_base_km} onChange={e => setFees(f => ({ ...f, delivery_base_km: Number(e.target.value) }))} className="mt-1" /></div>
                  <div><Label>Extra per km (RWF)</Label><Input type="number" value={fees.delivery_extra_per_km} onChange={e => setFees(f => ({ ...f, delivery_extra_per_km: Number(e.target.value) }))} className="mt-1" /></div>
                </div>
                <div className="max-w-md">
                  <Label>Free Delivery Threshold (RWF)</Label>
                  <Input type="number" value={fees.free_delivery_threshold} onChange={e => setFees(f => ({ ...f, free_delivery_threshold: Number(e.target.value) }))} className="mt-1" />
                  <p className="text-xs text-muted-foreground mt-1">If subtotal ≥ this amount, delivery is FREE for the buyer. Set to 0 to disable.</p>
                </div>
              </>
            )}
            <Button onClick={handleSaveAll} disabled={saving} className="rounded-xl"><Save className="mr-2 h-4 w-4" />{saving ? "Saving..." : "Save Delivery Config"}</Button>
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
    </div>
  );
}
