import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Clock, AlertOctagon, Save, Truck, LockKeyhole, Unlock } from "lucide-react";

type PurchaseLock = { id: string; market_id: string | null; seller_id: string | null; message: string };
type MarketOption = { id: string; name: string };
type SellerOption = { user_id: string; full_name: string | null };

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
  const [purchaseLocks, setPurchaseLocks] = useState<PurchaseLock[]>([]);
  const [markets, setMarkets] = useState<MarketOption[]>([]);
  const [sellers, setSellers] = useState<SellerOption[]>([]);
  const [selectedMarket, setSelectedMarket] = useState("");
  const [selectedSeller, setSelectedSeller] = useState("");
  const [marketLockReason, setMarketLockReason] = useState("");
  const [sellerLockReason, setSellerLockReason] = useState("");
  const [lockBusy, setLockBusy] = useState(false);

  const loadPurchaseLocks = async () => {
    const [{ data: locks }, { data: marketRows }, { data: roleRows }, { data: profiles }] = await Promise.all([
      (supabase as any).from("cart_purchase_locks").select("id, market_id, seller_id, message"),
      supabase.from("markets").select("id, name").order("name"),
      supabase.from("user_roles").select("user_id, role").eq("role", "seller"),
      supabase.from("profiles").select("user_id, full_name"),
    ]);
    setPurchaseLocks(locks || []);
    setMarkets(marketRows || []);
    const sellerIds = new Set((roleRows || []).map((role: any) => role.user_id));
    setSellers((profiles || []).filter((profile: any) => sellerIds.has(profile.user_id)));
  };

  const addPurchaseLock = async (kind: "market" | "seller") => {
    const targetId = kind === "market" ? selectedMarket : selectedSeller;
    if (!targetId) return;
    const reason = (kind === "market" ? marketLockReason : sellerLockReason).trim();
    if (!reason) {
      toast.error("Enter a message or reason buyers should see.");
      return;
    }
    setLockBusy(true);
    const { error } = await (supabase as any).from("cart_purchase_locks").insert({
      ...(kind === "market" ? { market_id: targetId } : { seller_id: targetId }),
      message: reason,
      created_by: user?.id || null,
    });
    setLockBusy(false);
    if (error) { toast.error(error.message || "Could not lock purchases"); return; }
    if (kind === "market") {
      setSelectedMarket("");
      setMarketLockReason("");
    } else {
      setSelectedSeller("");
      setSellerLockReason("");
    }
    toast.success(`${kind === "market" ? "Market" : "Seller"} locked for cart additions`);
    await loadPurchaseLocks();
  };

  const removePurchaseLock = async (lock: PurchaseLock) => {
    setLockBusy(true);
    const { error } = await (supabase as any).from("cart_purchase_locks").delete().eq("id", lock.id);
    setLockBusy(false);
    if (error) { toast.error(error.message || "Could not unlock purchases"); return; }
    toast.success("Cart additions are unlocked");
    await loadPurchaseLocks();
  };

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from("shop_settings" as any).select("*").eq("id", 1).maybeSingle();
      if (data) setS({ ...DEFAULTS, ...(data as any) });
      setLoading(false);
    })();
    void loadPurchaseLocks();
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

      <section className="rounded-xl border bg-card p-4 space-y-4">
        <div>
          <h3 className="font-semibold text-foreground">Market and seller cart locks</h3>
          <p className="text-xs text-muted-foreground">Temporarily stop buyers adding products from a market or seller to their carts. Existing cart items remain; buyers cannot increase their quantity while locked.</p>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2 rounded-lg border p-3">
            <Label>Lock a market</Label>
            <div className="flex gap-2">
              <select aria-label="Select market to lock" value={selectedMarket} onChange={event => setSelectedMarket(event.target.value)} className="h-10 min-w-0 flex-1 rounded-md border bg-background px-3 text-sm">
                <option value="">Select market</option>
                {markets.filter(market => !purchaseLocks.some(lock => lock.market_id === market.id)).map(market => <option key={market.id} value={market.id}>{market.name}</option>)}
              </select>
            </div>
            <Textarea aria-label="Reason shown to buyers for market lock" placeholder={`Message buyers about ${markets.find(market => market.id === selectedMarket)?.name || "this market"}…`} value={marketLockReason} onChange={event => setMarketLockReason(event.target.value)} maxLength={300} rows={2} />
            <Button type="button" size="sm" variant="destructive" disabled={!selectedMarket || !marketLockReason.trim() || lockBusy} onClick={() => void addPurchaseLock("market")}><LockKeyhole className="mr-1 h-4 w-4" />Lock market</Button>
          </div>
          <div className="space-y-2 rounded-lg border p-3">
            <Label>Lock a seller</Label>
            <div className="flex gap-2">
              <select aria-label="Select seller to lock" value={selectedSeller} onChange={event => setSelectedSeller(event.target.value)} className="h-10 min-w-0 flex-1 rounded-md border bg-background px-3 text-sm">
                <option value="">Select seller</option>
                {sellers.filter(seller => !purchaseLocks.some(lock => lock.seller_id === seller.user_id)).map(seller => <option key={seller.user_id} value={seller.user_id}>{seller.full_name || seller.user_id}</option>)}
              </select>
            </div>
            <Textarea aria-label="Reason shown to buyers for seller lock" placeholder={`Message buyers about ${sellers.find(seller => seller.user_id === selectedSeller)?.full_name || "this seller"}…`} value={sellerLockReason} onChange={event => setSellerLockReason(event.target.value)} maxLength={300} rows={2} />
            <Button type="button" size="sm" variant="destructive" disabled={!selectedSeller || !sellerLockReason.trim() || lockBusy} onClick={() => void addPurchaseLock("seller")}><LockKeyhole className="mr-1 h-4 w-4" />Lock seller</Button>
          </div>
        </div>
        <div className="space-y-2">
          {purchaseLocks.length === 0 ? <p className="text-sm text-muted-foreground">No markets or sellers are currently locked.</p> : purchaseLocks.map(lock => {
            const targetName = lock.market_id
              ? markets.find(market => market.id === lock.market_id)?.name || "Unknown market"
              : sellers.find(seller => seller.user_id === lock.seller_id)?.full_name || "Unknown seller";
            const kind = lock.market_id ? "Market" : "Seller";
            return <div key={lock.id} className="flex items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3">
              <div className="min-w-0"><p className="text-sm font-medium text-amber-950">{kind}: {targetName}</p><p className="text-xs text-amber-900">{lock.message}</p></div>
              <Button type="button" size="sm" variant="outline" disabled={lockBusy} onClick={() => void removePurchaseLock(lock)}><Unlock className="mr-1 h-4 w-4" />Unlock</Button>
            </div>;
          })}
        </div>
      </section>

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
