import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";

const VillageSettings = () => {
  const [enabled, setEnabled] = useState(true);
  const [tpl, setTpl] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    supabase.from("village_settings").select("*").eq("id", 1).maybeSingle().then(({ data }) => {
      if (data) { setEnabled(data.feature_enabled); setTpl(data.whatsapp_template || ""); }
    });
  }, []);

  const save = async () => {
    setLoading(true);
    const { error } = await supabase.from("village_settings").update({
      feature_enabled: enabled,
      whatsapp_template: tpl,
    }).eq("id", 1);
    setLoading(false);
    if (error) toast.error(error.message); else toast.success("Settings saved");
  };

  return (
    <Card className="p-6 space-y-4 max-w-2xl">
      <div className="flex items-center justify-between">
        <Label>Feature enabled (show "Shop in Your Village" button)</Label>
        <Switch checked={enabled} onCheckedChange={setEnabled} />
      </div>
      <div>
        <Label>WhatsApp message template</Label>
        <p className="text-xs text-muted-foreground mb-2">
          Available placeholders: {"{buyer_name}, {buyer_phone}, {items}, {subtotal}, {transport}, {commission}, {total_paid}"}
        </p>
        <Textarea rows={10} value={tpl} onChange={(e) => setTpl(e.target.value)} />
      </div>
      <Button onClick={save} disabled={loading}>Save</Button>
    </Card>
  );
};

export default VillageSettings;
