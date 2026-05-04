import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Trash2, Plus, Save } from "lucide-react";
import { toast } from "sonner";
import {
  TRANSPORT_MODE_LABELS, COMMISSION_MODE_LABELS,
  type TransportMode, type CommissionMode, type CommissionPayer,
} from "@/lib/village-pricing";

/** Admin-side pricing editor for a single vendor (replaces the vendor Settings page). */
const VillageVendorPricingAdmin = ({ vendorId, onClose }: { vendorId: string; onClose?: () => void }) => {
  const [v, setV] = useState<any>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    supabase.from("village_vendors").select("*").eq("id", vendorId).maybeSingle()
      .then(({ data }) => setV(data));
  }, [vendorId]);

  if (!v) return <p className="text-sm text-muted-foreground">Loading…</p>;

  const update = (patch: any) => setV({ ...v, ...patch });
  const updateRule = (key: "transport_rules" | "commission_rules", idx: number, patch: any) => {
    const arr = [...(v[key] || [])];
    arr[idx] = { ...arr[idx], ...patch };
    update({ [key]: arr });
  };
  const addRule = (key: "transport_rules" | "commission_rules", row: any) =>
    update({ [key]: [...(v[key] || []), row] });
  const removeRule = (key: "transport_rules" | "commission_rules", idx: number) =>
    update({ [key]: (v[key] || []).filter((_: any, i: number) => i !== idx) });

  const save = async () => {
    setSaving(true);
    const payload = {
      transport_mode: v.transport_mode,
      transport_fixed_amount: Number(v.transport_fixed_amount) || 0,
      transport_free_above: v.transport_free_above === "" || v.transport_free_above == null ? null : Number(v.transport_free_above),
      transport_rules: v.transport_rules || [],
      commission_mode: v.commission_mode,
      commission_payer: v.commission_payer,
      commission_percent: Number(v.commission_percent) || 0,
      commission_fixed_amount: Number(v.commission_fixed_amount) || 0,
      commission_rules: v.commission_rules || [],
    };
    const { error } = await supabase.from("village_vendors").update(payload).eq("id", vendorId);
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success("Saved");
    onClose?.();
  };

  return (
    <div className="space-y-4">
      <Card className="p-4 space-y-3">
        <h3 className="font-semibold">Transport / delivery cost</h3>
        <div>
          <Label>Mode</Label>
          <Select value={v.transport_mode} onValueChange={(val: TransportMode) => update({ transport_mode: val })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {Object.entries(TRANSPORT_MODE_LABELS).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        {v.transport_mode === "fixed" && (
          <div>
            <Label>Fixed amount (RWF)</Label>
            <Input type="number" value={v.transport_fixed_amount || ""} onChange={(e) => update({ transport_fixed_amount: Number(e.target.value) })} />
          </div>
        )}

        {v.transport_mode === "distance_range" && (
          <div className="space-y-2">
            <Label>Distance ranges (km → RWF)</Label>
            {(v.transport_rules || []).map((r: any, i: number) => (
              <div key={i} className="grid grid-cols-4 gap-2 items-center">
                <Input type="number" placeholder="Min km" value={r.min_km ?? ""} onChange={(e) => updateRule("transport_rules", i, { min_km: Number(e.target.value) })} />
                <Input type="number" placeholder="Max km (blank = ∞)" value={r.max_km ?? ""} onChange={(e) => updateRule("transport_rules", i, { max_km: e.target.value === "" ? null : Number(e.target.value) })} />
                <Input type="number" placeholder="Amount RWF" value={r.amount ?? ""} onChange={(e) => updateRule("transport_rules", i, { amount: Number(e.target.value) })} />
                <Button size="sm" variant="ghost" onClick={() => removeRule("transport_rules", i)}><Trash2 className="h-4 w-4" /></Button>
              </div>
            ))}
            <Button size="sm" variant="outline" onClick={() => addRule("transport_rules", { min_km: 0, max_km: 10, amount: 1000 })}>
              <Plus className="h-4 w-4 mr-1" /> Add range
            </Button>
          </div>
        )}

        {v.transport_mode === "percentage" && (
          <div className="space-y-2">
            <Label>Percentage tiers (subtotal range → %)</Label>
            {(v.transport_rules || []).map((r: any, i: number) => (
              <div key={i} className="grid grid-cols-4 gap-2 items-center">
                <Input type="number" placeholder="Min RWF" value={r.min_amount ?? ""} onChange={(e) => updateRule("transport_rules", i, { min_amount: Number(e.target.value) })} />
                <Input type="number" placeholder="Max RWF (blank = ∞)" value={r.max_amount ?? ""} onChange={(e) => updateRule("transport_rules", i, { max_amount: e.target.value === "" ? null : Number(e.target.value) })} />
                <Input type="number" placeholder="Percent" value={r.percent ?? ""} onChange={(e) => updateRule("transport_rules", i, { percent: Number(e.target.value) })} />
                <Button size="sm" variant="ghost" onClick={() => removeRule("transport_rules", i)}><Trash2 className="h-4 w-4" /></Button>
              </div>
            ))}
            <Button size="sm" variant="outline" onClick={() => addRule("transport_rules", { min_amount: 0, max_amount: null, percent: 5 })}>
              <Plus className="h-4 w-4 mr-1" /> Add tier
            </Button>
          </div>
        )}

        {v.transport_mode === "free_above" && (
          <div className="grid sm:grid-cols-2 gap-2">
            <div>
              <Label>Fixed amount when below threshold (RWF)</Label>
              <Input type="number" value={v.transport_fixed_amount || ""} onChange={(e) => update({ transport_fixed_amount: Number(e.target.value) })} />
            </div>
            <div>
              <Label>Free when subtotal ≥ (RWF)</Label>
              <Input type="number" placeholder="e.g. 300000" value={v.transport_free_above ?? ""} onChange={(e) => update({ transport_free_above: e.target.value === "" ? null : Number(e.target.value) })} />
            </div>
          </div>
        )}

        {v.transport_mode === "self_pickup_only" && (
          <p className="text-sm text-muted-foreground">Buyer must pick up — transport will always be 0.</p>
        )}

        {(v.transport_mode === "fixed" || v.transport_mode === "distance_range" || v.transport_mode === "percentage") && (
          <div>
            <Label>Free delivery if subtotal ≥ (optional)</Label>
            <Input type="number" placeholder="e.g. 300000" value={v.transport_free_above ?? ""} onChange={(e) => update({ transport_free_above: e.target.value === "" ? null : Number(e.target.value) })} />
          </div>
        )}
      </Card>

      <Card className="p-4 space-y-3">
        <h3 className="font-semibold">Commission</h3>
        <div className="grid sm:grid-cols-2 gap-2">
          <div>
            <Label>Mode</Label>
            <Select value={v.commission_mode} onValueChange={(val: CommissionMode) => update({ commission_mode: val })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {Object.entries(COMMISSION_MODE_LABELS).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Who pays</Label>
            <Select value={v.commission_payer} onValueChange={(val: CommissionPayer) => update({ commission_payer: val })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="buyer">Buyer pays (added at checkout)</SelectItem>
                <SelectItem value="vendor">Vendor pays (deducted from earnings)</SelectItem>
                <SelectItem value="shared">Shared (split)</SelectItem>
                <SelectItem value="embedded">Embedded in product price</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {v.commission_mode === "global_percentage" && (
          <div>
            <Label>Percentage of subtotal</Label>
            <Input type="number" value={v.commission_percent || ""} onChange={(e) => update({ commission_percent: Number(e.target.value) })} />
          </div>
        )}

        {v.commission_mode === "fixed" && (
          <div>
            <Label>Fixed amount per order (RWF)</Label>
            <Input type="number" value={v.commission_fixed_amount || ""} onChange={(e) => update({ commission_fixed_amount: Number(e.target.value) })} />
          </div>
        )}

        {v.commission_mode === "tiered" && (
          <div className="space-y-2">
            <Label>Tiers (subtotal range → percent OR fixed)</Label>
            {(v.commission_rules || []).map((r: any, i: number) => (
              <div key={i} className="grid grid-cols-5 gap-2 items-center">
                <Input type="number" placeholder="Min RWF" value={r.min_amount ?? ""} onChange={(e) => updateRule("commission_rules", i, { min_amount: Number(e.target.value) })} />
                <Input type="number" placeholder="Max RWF" value={r.max_amount ?? ""} onChange={(e) => updateRule("commission_rules", i, { max_amount: e.target.value === "" ? null : Number(e.target.value) })} />
                <Input type="number" placeholder="Percent" value={r.percent ?? ""} onChange={(e) => updateRule("commission_rules", i, { percent: e.target.value === "" ? undefined : Number(e.target.value), fixed: undefined })} />
                <Input type="number" placeholder="OR fixed" value={r.fixed ?? ""} onChange={(e) => updateRule("commission_rules", i, { fixed: e.target.value === "" ? undefined : Number(e.target.value), percent: undefined })} />
                <Button size="sm" variant="ghost" onClick={() => removeRule("commission_rules", i)}><Trash2 className="h-4 w-4" /></Button>
              </div>
            ))}
            <Button size="sm" variant="outline" onClick={() => addRule("commission_rules", { min_amount: 0, max_amount: 10000, percent: 5 })}>
              <Plus className="h-4 w-4 mr-1" /> Add tier
            </Button>
          </div>
        )}
      </Card>

      <div className="flex gap-2">
        <Button onClick={save} disabled={saving}><Save className="h-4 w-4 mr-2" /> {saving ? "Saving…" : "Save pricing"}</Button>
        {onClose && <Button variant="ghost" onClick={onClose}>Close</Button>}
      </div>
    </div>
  );
};

export default VillageVendorPricingAdmin;
