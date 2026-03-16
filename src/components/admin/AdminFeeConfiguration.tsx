import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { Settings, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function AdminFeeConfiguration() {
  const { user } = useAuth();
  const [fees, setFees] = useState({
    id: "",
    transport_fee_per_km: 200,
    agent_commission_percent: 5,
    client_fee_percent: 3,
    seller_fee_percent: 2,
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
    }).eq("id", fees.id);

    if (error) {
      toast.error("Failed to update fees");
    } else {
      await supabase.from("admin_activity_logs").insert({
        admin_id: user!.id,
        action: "fee_configuration_update",
        reason: `Updated fees: transport=${fees.transport_fee_per_km}/km, agent=${fees.agent_commission_percent}%, client=${fees.client_fee_percent}%, seller=${fees.seller_fee_percent}%`,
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
    <div className="max-w-2xl">
      <div className="mb-6 flex items-center gap-2">
        <Settings className="h-5 w-5 text-primary" />
        <h2 className="text-lg font-semibold text-foreground">Platform Fee Configuration</h2>
      </div>

      <div className="space-y-6">
        <div className="rounded-xl border bg-card p-6 space-y-4">
          <h3 className="font-medium text-foreground">Transport Fees</h3>
          <div>
            <Label htmlFor="transport">Transport Fee per KM (RWF)</Label>
            <Input
              id="transport"
              type="number"
              value={fees.transport_fee_per_km}
              onChange={e => setFees(f => ({ ...f, transport_fee_per_km: Number(e.target.value) }))}
              className="mt-1 max-w-xs"
            />
            <p className="text-xs text-muted-foreground mt-1">Fee charged per kilometer of delivery distance</p>
          </div>
        </div>

        <div className="rounded-xl border bg-card p-6 space-y-4">
          <h3 className="font-medium text-foreground">Commission & Service Fees</h3>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <Label htmlFor="agent">Agent Commission (%)</Label>
              <Input
                id="agent"
                type="number"
                step="0.1"
                value={fees.agent_commission_percent}
                onChange={e => setFees(f => ({ ...f, agent_commission_percent: Number(e.target.value) }))}
                className="mt-1"
              />
              <p className="text-xs text-muted-foreground mt-1">Commission earned by agents</p>
            </div>
            <div>
              <Label htmlFor="client">Client Service Fee (%)</Label>
              <Input
                id="client"
                type="number"
                step="0.1"
                value={fees.client_fee_percent}
                onChange={e => setFees(f => ({ ...f, client_fee_percent: Number(e.target.value) }))}
                className="mt-1"
              />
              <p className="text-xs text-muted-foreground mt-1">Additional charge on client's order</p>
            </div>
            <div>
              <Label htmlFor="seller">Seller Fee (%)</Label>
              <Input
                id="seller"
                type="number"
                step="0.1"
                value={fees.seller_fee_percent}
                onChange={e => setFees(f => ({ ...f, seller_fee_percent: Number(e.target.value) }))}
                className="mt-1"
              />
              <p className="text-xs text-muted-foreground mt-1">Fee deducted from seller earnings</p>
            </div>
          </div>
        </div>

        <div className="rounded-xl border bg-muted/50 p-4">
          <h4 className="font-medium text-foreground mb-2">Fee Summary Example</h4>
          <p className="text-sm text-muted-foreground">
            For a 10,000 RWF order with 5 km delivery:
          </p>
          <ul className="text-sm text-muted-foreground mt-1 space-y-1">
            <li>• Client pays: {(10000 + 10000 * fees.client_fee_percent / 100 + fees.transport_fee_per_km * 5).toLocaleString()} RWF (order + {fees.client_fee_percent}% service + {(fees.transport_fee_per_km * 5).toLocaleString()} transport)</li>
            <li>• Agent earns: {(10000 * fees.agent_commission_percent / 100).toLocaleString()} RWF ({fees.agent_commission_percent}% commission)</li>
            <li>• Seller pays: {(10000 * fees.seller_fee_percent / 100).toLocaleString()} RWF ({fees.seller_fee_percent}% platform fee)</li>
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
