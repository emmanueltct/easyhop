import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface PaymentSettings {
  system_momo_number: string;
  system_momo_name: string;
  /** "system" = everyone pays the platform number; "direct_seller" = pay approved sellers directly */
  payout_mode: "system" | "direct_seller";
  /** When true, individual sellers with an approved account are paid directly even in system mode */
  allow_seller_direct: boolean;
  instructions: string;
}

export interface SellerPaymentAccount {
  seller_id: string;
  momo_number: string;
  momo_name: string;
  direct_payment_enabled: boolean;
  approved: boolean;
}

const DEFAULTS: PaymentSettings = {
  system_momo_number: "",
  system_momo_name: "",
  payout_mode: "system",
  allow_seller_direct: false,
  instructions: "",
};

export const usePaymentSettings = () => {
  const [settings, setSettings] = useState<PaymentSettings>(DEFAULTS);
  const [loading, setLoading] = useState(true);

  const refresh = async () => {
    const { data } = await (supabase as any)
      .from("payment_settings")
      .select("*")
      .eq("id", 1)
      .maybeSingle();
    if (data) setSettings({ ...DEFAULTS, ...data });
    setLoading(false);
  };

  useEffect(() => { refresh(); }, []);

  return { settings, loading, refresh };
};

/** Fetch payment accounts for a set of sellers */
export const useSellerPaymentAccounts = (sellerIds: string[]) => {
  const [accounts, setAccounts] = useState<Record<string, SellerPaymentAccount>>({});
  const key = sellerIds.filter(Boolean).sort().join(",");

  useEffect(() => {
    const ids = key ? key.split(",") : [];
    if (ids.length === 0) { setAccounts({}); return; }
    (async () => {
      const { data } = await (supabase as any)
        .from("seller_payment_accounts")
        .select("*")
        .in("seller_id", ids);
      const map: Record<string, SellerPaymentAccount> = {};
      (data || []).forEach((a: SellerPaymentAccount) => { map[a.seller_id] = a; });
      setAccounts(map);
    })();
  }, [key]);

  return accounts;
};

/**
 * Resolve where the buyer should send money.
 * Returns the platform account, or the seller account when direct payment applies
 * (single-seller order + seller approved + enabled by mode/flag).
 */
export const resolvePaymentTarget = (
  settings: PaymentSettings,
  sellerAccounts: Record<string, SellerPaymentAccount>,
  sellerIds: string[]
): { number: string; name: string; direct: boolean; sellerId?: string } => {
  const unique = Array.from(new Set(sellerIds.filter(Boolean)));
  const directAllowed = settings.payout_mode === "direct_seller" || settings.allow_seller_direct;
  if (directAllowed && unique.length === 1) {
    const acc = sellerAccounts[unique[0]];
    if (acc?.approved && acc.direct_payment_enabled && acc.momo_number) {
      return { number: acc.momo_number, name: acc.momo_name || "Seller", direct: true, sellerId: unique[0] };
    }
  }
  return { number: settings.system_momo_number, name: settings.system_momo_name, direct: false };
};
