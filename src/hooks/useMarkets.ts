import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface DbMarket {
  id: string;
  name: string;
  description: string;
  image_url: string | null;
  lat: number;
  lng: number;
  address: string | null;
  nearest_street: string | null;
  created_at: string;
}

export const useMarkets = () => {
  const [markets, setMarkets] = useState<DbMarket[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetch = async () => {
      const { data } = await supabase.from("markets").select("*").order("name");
      setMarkets((data as DbMarket[]) || []);
      setLoading(false);
    };
    fetch();
  }, []);

  return { markets, loading };
};
