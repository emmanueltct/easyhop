import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Smartphone, Save, Users } from "lucide-react";
import { toast } from "sonner";

interface SellerAccount {
  id: string;
  seller_id: string;
  momo_number: string;
  momo_name: string;
  direct_payment_enabled: boolean;
  approved: boolean;
  seller_name?: string;
}

const AdminPaymentSettings = () => {
  const { user } = useAuth();
  const [settings, setSettings] = useState<any>({
    system_momo_number: "",
    system_momo_name: "",
    payout_mode: "system",
    allow_seller_direct: false,
    instructions: "",
  });
  const [accounts, setAccounts] = useState<SellerAccount[]>([]);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    const [{ data: s }, { data: accs }] = await Promise.all([
      (supabase as any).from("payment_settings").select("*").eq("id", 1).maybeSingle(),
      (supabase as any).from("seller_payment_accounts").select("*").order("created_at", { ascending: false }),
    ]);
    if (s) setSettings(s);
    const list: SellerAccount[] = accs || [];
    if (list.length) {
      const { data: profiles } = await supabase
        .from("profiles").select("user_id, full_name").in("user_id", list.map(a => a.seller_id));
      const nameMap: Record<string, string> = {};
      (profiles || []).forEach((p: any) => { nameMap[p.user_id] = p.full_name || "Seller"; });
      list.forEach(a => { a.seller_name = nameMap[a.seller_id] || "Seller"; });
    }
    setAccounts(list);
  };

  useEffect(() => { load(); }, []);

  const save = async () => {
    if (!settings.system_momo_number?.trim() || !settings.system_momo_name?.trim()) {
      toast.error("Enter the platform MoMo number and the registered name");
      return;
    }
    setSaving(true);
    const { error } = await (supabase as any).from("payment_settings").upsert({
      id: 1,
      system_momo_number: settings.system_momo_number.trim(),
      system_momo_name: settings.system_momo_name.trim(),
      payout_mode: settings.payout_mode,
      allow_seller_direct: !!settings.allow_seller_direct,
      instructions: (settings.instructions || "").trim(),
      updated_by: user?.id || null,
    });
    setSaving(false);
    if (error) { toast.error("Failed to save payment settings"); return; }
    toast.success("Payment settings saved");
    load();
  };

  const toggleApproval = async (a: SellerAccount, approved: boolean) => {
    const { error } = await (supabase as any)
      .from("seller_payment_accounts").update({ approved }).eq("id", a.id);
    if (error) { toast.error("Failed to update seller"); return; }
    toast.success(approved ? "Seller approved for direct payment" : "Direct payment revoked");
    load();
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border bg-card p-5 shadow-sm">
        <div className="mb-4 flex items-center gap-2">
          <Smartphone className="h-5 w-5 text-primary" />
          <h3 className="font-semibold text-foreground">Payment collection</h3>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label className="text-xs">Platform Mobile Money number</Label>
            <Input
              value={settings.system_momo_number || ""}
              onChange={e => setSettings({ ...settings, system_momo_number: e.target.value })}
              placeholder="0788696436"
              className="mt-1"
            />
          </div>
          <div>
            <Label className="text-xs">Name registered on the number</Label>
            <Input
              value={settings.system_momo_name || ""}
              onChange={e => setSettings({ ...settings, system_momo_name: e.target.value })}
              placeholder="e.g. MUNEZERO Emmanuel"
              className="mt-1"
            />
          </div>
        </div>

        <div className="mt-5">
          <Label className="text-xs">Where should buyers send money?</Label>
          <RadioGroup
            value={settings.payout_mode}
            onValueChange={(v) => setSettings({ ...settings, payout_mode: v })}
            className="mt-2 grid gap-2"
          >
            {[
              { v: "system", title: "All payments to the platform number", desc: "Every buyer pays the number above. Sellers are settled through their wallet." },
              { v: "direct_seller", title: "Pay sellers directly when possible", desc: "Orders from a single approved seller are paid to that seller's own number; everyone else pays the platform number." },
            ].map(o => (
              <label
                key={o.v}
                htmlFor={`pm-${o.v}`}
                className={`flex items-start gap-2 rounded-lg border p-3 cursor-pointer transition-colors ${settings.payout_mode === o.v ? "border-primary bg-primary/5" : "border-border hover:border-primary/40"}`}
              >
                <RadioGroupItem value={o.v} id={`pm-${o.v}`} className="mt-0.5" />
                <div>
                  <p className="text-sm font-medium text-foreground">{o.title}</p>
                  <p className="text-xs text-muted-foreground">{o.desc}</p>
                </div>
              </label>
            ))}
          </RadioGroup>
        </div>

        <div className="mt-4 flex items-center justify-between rounded-lg border bg-muted/30 px-3 py-2.5">
          <div>
            <p className="text-sm font-medium text-foreground">Allow individual seller exceptions</p>
            <p className="text-xs text-muted-foreground">
              Even in platform mode, approved sellers below can receive payments on their own number.
            </p>
          </div>
          <Switch
            checked={!!settings.allow_seller_direct}
            onCheckedChange={v => setSettings({ ...settings, allow_seller_direct: v })}
          />
        </div>

        <div className="mt-4">
          <Label className="text-xs">Payment instructions shown at checkout (optional)</Label>
          <Textarea
            value={settings.instructions || ""}
            onChange={e => setSettings({ ...settings, instructions: e.target.value })}
            rows={2}
            placeholder="e.g. Dial *182*1*1# and send the exact total, then paste the transaction ID below."
            className="mt-1"
          />
        </div>

        <Button className="mt-4" onClick={save} disabled={saving}>
          <Save className="mr-2 h-4 w-4" /> Save payment settings
        </Button>
      </div>

      <div className="rounded-xl border bg-card p-5 shadow-sm">
        <div className="mb-3 flex items-center gap-2">
          <Users className="h-5 w-5 text-primary" />
          <h3 className="font-semibold text-foreground">Seller payment accounts</h3>
        </div>
        {accounts.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">No seller has submitted payment details yet.</p>
        ) : (
          <div className="space-y-2">
            {accounts.map(a => (
              <div key={a.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground">{a.seller_name}</p>
                  <p className="text-xs text-muted-foreground">
                    {a.momo_number || "— no number —"} · {a.momo_name || "—"}
                  </p>
                  {!a.direct_payment_enabled && (
                    <p className="text-[11px] text-amber-600">Seller has direct payment turned off</p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={a.approved ? "default" : "secondary"} className="text-[10px]">
                    {a.approved ? "Approved" : "Not approved"}
                  </Badge>
                  <Switch checked={a.approved} onCheckedChange={v => toggleApproval(a, v)} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminPaymentSettings;
