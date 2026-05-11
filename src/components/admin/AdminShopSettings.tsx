import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Clock, AlertOctagon, Save, Truck } from "lucide-react";

interface Settings {
  is_open_24h: boolean;
  opening_time: string;
  closing_time: string;
  closed_message: string;
  emergency_closed: boolean;
  emergency_message: string;
  delivery_time_message: string;
}

const DEFAULTS: Settings = {
  is_open_24h: false,
  opening_time: "08:00:00",
  closing_time: "20:00:00",
  closed_message: "We are currently closed. Please come back during our working hours.",
  emergency_closed: false,
  emergency_message: "The shop is temporarily closed. We'll be back soon.",
  delivery_time_message: "Your order will be delivered within 1-3 hours.",
};

export default function AdminShopSettings() {
  const { user } = useAuth();
  const [s, setS] = useState<Settings>(DEFAULTS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from("shop_settings" as any).select("*").eq("id", 1).maybeSingle();
      if (data) setS({ ...DEFAULTS, ...(data as any) });
      setLoading(false);
    })();
  }, []);

  const save = async () => {
    setSaving(true);
    const payload = { ...s, id: 1, updated_by: user?.id, updated_at: new Date().toISOString() };
    const { error } = await supabase.from("shop_settings" as any).upsert(payload as any, { onConflict: "id" });
    setSaving(false);
    if (error) { toast.error("Failed to save settings"); return; }
    toast.success("Shop settings saved");
  };

  if (loading) return <div className="flex justify-center py-20"><div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" /></div>;

  const toShort = (t: string) => (t || "").slice(0, 5);

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h2 className="text-lg font-bold text-foreground">Shop / Market Hours</h2>
        <p className="text-sm text-muted-foreground">Control when buyers can add items to cart and place orders.</p>
      </div>

      {/* Emergency close */}
      <div className={`rounded-xl border p-4 ${s.emergency_closed ? "border-destructive bg-destructive/5" : "bg-card"}`}>
        <div className="flex items-start justify-between gap-4">
          <div className="flex gap-3">
            <AlertOctagon className={`h-5 w-5 mt-0.5 ${s.emergency_closed ? "text-destructive" : "text-muted-foreground"}`} />
            <div>
              <Label className="font-semibold">Emergency Close</Label>
              <p className="text-xs text-muted-foreground">Force-close the shop right now (overrides working hours).</p>
            </div>
          </div>
          <Switch checked={s.emergency_closed} onCheckedChange={(v) => setS({ ...s, emergency_closed: v })} />
        </div>
        {s.emergency_closed && (
          <div className="mt-3">
            <Label className="text-xs">Message shown to users</Label>
            <Textarea value={s.emergency_message} onChange={(e) => setS({ ...s, emergency_message: e.target.value })} rows={2} className="mt-1" />
          </div>
        )}
      </div>

      {/* 24/7 toggle */}
      <div className="rounded-xl border bg-card p-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex gap-3">
            <Clock className="h-5 w-5 mt-0.5 text-primary" />
            <div>
              <Label className="font-semibold">Open 24 Hours</Label>
              <p className="text-xs text-muted-foreground">When ON, buyers can order anytime.</p>
            </div>
          </div>
          <Switch checked={s.is_open_24h} onCheckedChange={(v) => setS({ ...s, is_open_24h: v })} />
        </div>

        {!s.is_open_24h && (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <Label className="text-xs">Opening Time</Label>
              <Input type="time" value={toShort(s.opening_time)} onChange={(e) => setS({ ...s, opening_time: e.target.value + ":00" })} className="mt-1" />
            </div>
            <div>
              <Label className="text-xs">Closing Time</Label>
              <Input type="time" value={toShort(s.closing_time)} onChange={(e) => setS({ ...s, closing_time: e.target.value + ":00" })} className="mt-1" />
            </div>
            <div className="sm:col-span-2">
              <Label className="text-xs">Closed Message (shown outside hours)</Label>
              <Textarea value={s.closed_message} onChange={(e) => setS({ ...s, closed_message: e.target.value })} rows={2} className="mt-1" />
            </div>
          </div>
        )}
      </div>

      {/* Delivery message */}
      <div className="rounded-xl border bg-card p-4">
        <div className="flex gap-3 mb-3">
          <Truck className="h-5 w-5 mt-0.5 text-primary" />
          <div>
            <Label className="font-semibold">Order Delivery Message</Label>
            <p className="text-xs text-muted-foreground">Shown to buyers right after placing an order.</p>
          </div>
        </div>
        <Textarea value={s.delivery_time_message} onChange={(e) => setS({ ...s, delivery_time_message: e.target.value })} rows={2} placeholder="e.g. Your order will be delivered within 1-3 hours." />
      </div>

      <div className="flex justify-end">
        <Button onClick={save} disabled={saving} className="rounded-xl">
          <Save className="mr-2 h-4 w-4" /> {saving ? "Saving…" : "Save Settings"}
        </Button>
      </div>
    </div>
  );
}
