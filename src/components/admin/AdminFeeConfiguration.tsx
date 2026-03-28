import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { Settings, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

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

  useEffect(() => {
    const fetchFees = async () => {
      const { data } = await supabase.from("platform_fees").select("*").limit(1).single();
      if (data) {
        setFees({
          id: data.id,
          transport_fee_per_km: data.transport_fee_per_km,
          agent_commission_percent: Number(data.agent_commission_percent),
          client_fee_percent: Number(data.client_fee_percent),
          seller_fee_percent: Number(data.seller_fee_percent),
          commission_mode: (data as any).commission_mode || "buyer",
          commission_seller_share: Number((data as any).commission_seller_share || 0),
          commission_buyer_share: Number((data as any).commission_buyer_share || 100),
          delivery_mode: (data as any).delivery_mode || "calculated",
          delivery_base_price: (data as any).delivery_base_price || 1500,
          delivery_base_km: Number((data as any).delivery_base_km || 3),
          delivery_extra_per_km: (data as any).delivery_extra_per_km || 300,
          min_order_amount: (data as any).min_order_amount || 0,
        });
      }
      setLoading(false);
    };
    fetchFees();
  }, []);

  const handleSave = async () => {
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

    if (error) {
      toast.error("Failed to update fees");
    } else {
      await supabase.from("admin_activity_logs").insert({
        admin_id: user!.id,
        action: "fee_configuration_update",
        reason: `Updated fees config`,
      });
      toast.success("Fee configuration updated");
    }
    setSaving(false);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="max-w-3xl">
      <div className="mb-6 flex items-center gap-2">
        <Settings className="h-5 w-5 text-primary" />
        <h2 className="text-lg font-semibold text-foreground">Platform Fee Configuration</h2>
      </div>

      <div className="space-y-6">
        {/* Commission Mode */}
        <div className="rounded-xl border bg-card p-6 space-y-4">
          <h3 className="font-medium text-foreground">Commission Mode</h3>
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
              {fees.commission_mode === "embedded" && "Commission added to displayed product price"}
            </p>
          </div>

          {fees.commission_mode === "shared" && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label>Seller Share (%)</Label>
                <Input type="number" value={fees.commission_seller_share} onChange={e => setFees(f => ({ ...f, commission_seller_share: Number(e.target.value), commission_buyer_share: 100 - Number(e.target.value) }))} className="mt-1" />
              </div>
              <div>
                <Label>Buyer Share (%)</Label>
                <Input type="number" value={fees.commission_buyer_share} disabled className="mt-1 bg-muted" />
              </div>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <Label>Total Commission (%)</Label>
              <Input type="number" step="0.1" value={fees.client_fee_percent + fees.seller_fee_percent} onChange={e => {
                const total = Number(e.target.value);
                if (fees.commission_mode === "buyer") setFees(f => ({ ...f, client_fee_percent: total, seller_fee_percent: 0 }));
                else if (fees.commission_mode === "seller" || fees.commission_mode === "embedded") setFees(f => ({ ...f, seller_fee_percent: total, client_fee_percent: 0 }));
                else {
                  const buyerPart = Math.round(total * fees.commission_buyer_share / 100 * 10) / 10;
                  setFees(f => ({ ...f, client_fee_percent: buyerPart, seller_fee_percent: total - buyerPart }));
                }
              }} className="mt-1" />
            </div>
            <div>
              <Label>Agent Commission (%)</Label>
              <Input type="number" step="0.1" value={fees.agent_commission_percent} onChange={e => setFees(f => ({ ...f, agent_commission_percent: Number(e.target.value) }))} className="mt-1" />
              <p className="text-xs text-muted-foreground mt-1">Share of commission allocated to agents</p>
            </div>
          </div>
        </div>

        {/* Delivery Configuration */}
        <div className="rounded-xl border bg-card p-6 space-y-4">
          <h3 className="font-medium text-foreground">Delivery Configuration</h3>
          <div>
            <Label>Delivery Mode</Label>
            <Select value={fees.delivery_mode} onValueChange={v => setFees(f => ({ ...f, delivery_mode: v }))}>
              <SelectTrigger className="mt-1 max-w-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="calculated">System Calculated (by distance)</SelectItem>
                <SelectItem value="negotiable">Negotiable (paid to driver on delivery)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {fees.delivery_mode === "calculated" && (
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <Label>Base Price (RWF)</Label>
                <Input type="number" value={fees.delivery_base_price} onChange={e => setFees(f => ({ ...f, delivery_base_price: Number(e.target.value) }))} className="mt-1" />
                <p className="text-xs text-muted-foreground mt-1">For first {fees.delivery_base_km} km</p>
              </div>
              <div>
                <Label>Base Distance (km)</Label>
                <Input type="number" step="0.5" value={fees.delivery_base_km} onChange={e => setFees(f => ({ ...f, delivery_base_km: Number(e.target.value) }))} className="mt-1" />
              </div>
              <div>
                <Label>Extra per km (RWF)</Label>
                <Input type="number" value={fees.delivery_extra_per_km} onChange={e => setFees(f => ({ ...f, delivery_extra_per_km: Number(e.target.value) }))} className="mt-1" />
              </div>
            </div>
          )}

          {fees.delivery_mode === "negotiable" && (
            <p className="text-sm text-muted-foreground bg-muted/50 rounded-lg p-3">
              Transport cost will be paid directly to the driver upon delivery. Checkout will show: "Transport cost paid on delivery"
            </p>
          )}

          <div>
            <Label>Minimum Order Amount (RWF)</Label>
            <Input type="number" value={fees.min_order_amount} onChange={e => setFees(f => ({ ...f, min_order_amount: Number(e.target.value) }))} className="mt-1 max-w-xs" />
            <p className="text-xs text-muted-foreground mt-1">Set to 0 for no minimum</p>
          </div>
        </div>

        {/* Fee Summary */}
        <div className="rounded-xl border bg-muted/50 p-4">
          <h4 className="font-medium text-foreground mb-2">Fee Summary Example</h4>
          <p className="text-sm text-muted-foreground">For a 10,000 RWF order with 5 km delivery:</p>
          <ul className="text-sm text-muted-foreground mt-1 space-y-1">
            {fees.delivery_mode === "calculated" ? (
              <li>• Transport: {(fees.delivery_base_price + Math.max(0, 5 - fees.delivery_base_km) * fees.delivery_extra_per_km).toLocaleString()} RWF (base {fees.delivery_base_price.toLocaleString()} + {Math.max(0, 5 - fees.delivery_base_km)}km × {fees.delivery_extra_per_km})</li>
            ) : (
              <li>• Transport: Negotiable (paid to driver)</li>
            )}
            {fees.commission_mode === "buyer" && <li>• Buyer pays: {(10000 * fees.client_fee_percent / 100).toLocaleString()} RWF commission ({fees.client_fee_percent}%)</li>}
            {fees.commission_mode === "seller" && <li>• Seller pays: {(10000 * fees.seller_fee_percent / 100).toLocaleString()} RWF commission ({fees.seller_fee_percent}%)</li>}
            {fees.commission_mode === "shared" && (
              <>
                <li>• Buyer pays: {(10000 * fees.client_fee_percent / 100).toLocaleString()} RWF ({fees.client_fee_percent}%)</li>
                <li>• Seller pays: {(10000 * fees.seller_fee_percent / 100).toLocaleString()} RWF ({fees.seller_fee_percent}%)</li>
              </>
            )}
            {fees.commission_mode === "embedded" && <li>• Displayed price: {(10000 * (1 + fees.seller_fee_percent / 100)).toLocaleString()} RWF (embedded {fees.seller_fee_percent}%)</li>}
            <li>• Agent earns: {(10000 * fees.agent_commission_percent / 100).toLocaleString()} RWF ({fees.agent_commission_percent}% of total)</li>
          </ul>
        </div>

        <Button onClick={handleSave} disabled={saving} className="rounded-xl">
          <Save className="mr-2 h-4 w-4" />
          {saving ? "Saving..." : "Save Configuration"}
        </Button>
      </div>
    </div>
  );
}
