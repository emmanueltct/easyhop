import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export type VillageSettings = {
  feature_enabled: boolean;
  whatsapp_template: string;
};

const DEFAULT_TEMPLATE = `Order of {buyer_name} / {buyer_phone}
-----------------details----------------
{items}
----------------------
Subtotal: {subtotal}
Transport: {transport}
Commission: {commission}
----------------------
Total Paid: {total_paid}`;

export const useVillageSettings = () => {
  const [settings, setSettings] = useState<VillageSettings>({
    feature_enabled: true,
    whatsapp_template: DEFAULT_TEMPLATE,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from("village_settings").select("*").eq("id", 1).maybeSingle();
      if (data) {
        setSettings({
          feature_enabled: data.feature_enabled,
          whatsapp_template: data.whatsapp_template || DEFAULT_TEMPLATE,
        });
      }
      setLoading(false);
    })();
  }, []);

  return { settings, loading, DEFAULT_TEMPLATE };
};
