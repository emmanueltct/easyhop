import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Send, Search } from "lucide-react";
import { toast } from "sonner";
import VillageBuyerLayout from "@/components/village/VillageBuyerLayout";
import VillageTransactionsReport from "@/components/village/VillageTransactionsReport";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";

const normalizePhone = (raw: string) => {
  let phone = (raw || "").replace(/\D/g, "");
  if (phone.startsWith("00")) phone = phone.slice(2);
  if (phone.startsWith("0")) phone = "250" + phone.slice(1);
  if (phone.length === 9) phone = "250" + phone;
  return phone;
};

const generateToken = () => {
  // 16-char URL-safe token
  const arr = new Uint8Array(12);
  crypto.getRandomValues(arr);
  return btoa(String.fromCharCode(...arr)).replace(/[+/=]/g, (c) => ({ "+": "-", "/": "_", "=": "" }[c]!));
};

const VillageTrack = () => {
  const [params] = useSearchParams();
  const [phone, setPhone] = useState(params.get("phone") || "");
  const [code, setCode] = useState(params.get("code") || "");
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [knownPhone, setKnownPhone] = useState<string | null>(null);

  const token = params.get("t");

  // If a token is in the URL, fetch orders directly
  useEffect(() => {
    if (!token) return;
    (async () => {
      setLoading(true);
      setSearched(true);
      try {
        const { data, error } = await supabase.rpc("village_lookup_by_token", { _token: token });
        if (error) throw error;
        const row = (data as any[])?.[0];
        if (!row) {
          toast.error("Tracking link not found or expired.");
          return;
        }
        setKnownPhone(row.buyer_phone);
        const list = (row.orders as any[]) || [];
        setOrders(await attachDetails(list, row.buyer_phone));
      } catch (e: any) {
        toast.error(e.message || "Lookup failed");
      } finally {
        setLoading(false);
      }
    })();
  }, [token]);

  // Legacy fallback: phone + code in URL
  useEffect(() => {
    if (token) return;
    if (params.get("phone") && params.get("code") && !searched) {
      lookupByCode(params.get("phone")!, params.get("code")!);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Fetches items (via phone-verified lookup) and vendor info for a list of orders
  const attachDetails = async (list: any[], phoneForLookup: string) => {
    if (list.length === 0) return [];
    const { data: items } = await supabase.rpc("village_track_items" as any, {
      _order_ids: list.map((o) => o.id),
      _phone: phoneForLookup,
    });
    const itemsByOrder: Record<string, any[]> = {};
    ((items as any[]) || []).forEach((i) => {
      (itemsByOrder[i.order_id] = itemsByOrder[i.order_id] || []).push(i);
    });
    return Promise.all(list.map(async (o) => {
      const { data: vendor } = await supabase
        .from("village_vendors")
        .select("name, business_name, phone")
        .eq("id", o.vendor_id)
        .maybeSingle();
      return { ...o, items: itemsByOrder[o.id] || [], vendor };
    }));
  };

  const lookupByCode = async (p: string, c: string) => {
    setLoading(true);
    setSearched(true);
    try {
      const { data, error } = await supabase.rpc("village_lookup_orders", { _phone: p, _code: c });
      if (error) throw error;
      const list = (data as any[]) || [];
      setOrders(await attachDetails(list, p));
    } catch (e: any) {
      toast.error(e.message || "Lookup failed");
    } finally {
      setLoading(false);
    }
  };

  // Generate tracking link → open WhatsApp prefilled to user's own number
  const generateAndShare = async () => {
    const cleaned = phone.trim();
    if (!cleaned || cleaned.replace(/\D/g, "").length < 9) {
      toast.error("Enter a valid phone number");
      return;
    }
    // Open WhatsApp tab synchronously (preserve user gesture)
    const waWindow = window.open("about:blank", "_blank", "noopener,noreferrer");
    setLoading(true);
    try {
      const tok = generateToken();
      const { error } = await supabase.from("village_tracking_links").insert({
        buyer_phone: cleaned,
        token: tok,
        user_agent: navigator.userAgent.slice(0, 500),
      });
      if (error) throw error;
      const trackUrl = `${window.location.origin}/village/track?t=${tok}`;
      const message = `📦 My Sokofresh Village orders\nTrack here: ${trackUrl}`;
      const waPhone = normalizePhone(cleaned);
      const waUrl = `https://wa.me/${waPhone}?text=${encodeURIComponent(message)}`;
      if (waWindow) {
        waWindow.location.href = waUrl;
        toast.success("Tracking link generated and opened in WhatsApp.");
      } else {
        toast.error("Unable to open WhatsApp. Please check your browser settings or try again.");
        window.location.href = waUrl;
      }
    } catch (e: any) {
      if (waWindow) waWindow.close();
      toast.error(e.message || "Failed to generate tracking link");
    } finally {
      setLoading(false);
    }
  };

  const lookupNow = async () => {
    if (code.trim()) return lookupByCode(phone.trim(), code.trim());
    // No code: generate tracking link via WhatsApp
    return generateAndShare();
  };

  return (
    <VillageBuyerLayout title="Track your orders" back={{ to: "/village", label: "Home" }}>
      {!token && (
        <Card className="p-4 mb-6 space-y-3">
          <p className="text-sm text-muted-foreground">
            Enter your phone number — we'll send a secure tracking link to your WhatsApp so you can view all your orders anytime.
          </p>
          <Input
            placeholder="Phone number used at checkout"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            maxLength={20}
            inputMode="tel"
          />
          <Input
            placeholder="(Optional) Tracking code from confirmation"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            maxLength={12}
          />
          <Button onClick={lookupNow} disabled={loading} className="w-full">
            {code.trim() ? <><Search className="mr-2 h-4 w-4" /> Find by code</> : <><Send className="mr-2 h-4 w-4" /> Send tracking link to my WhatsApp</>}
          </Button>
        </Card>
      )}

      {token && knownPhone && (
        <p className="text-sm text-muted-foreground mb-4">Showing orders for <span className="font-mono">{knownPhone}</span>.</p>
      )}

      {token && knownPhone ? (
        <Tabs defaultValue="orders" className="w-full">
          <TabsList>
            <TabsTrigger value="orders">Orders <Badge variant="secondary" className="ml-2">{orders.length}</Badge></TabsTrigger>
            <TabsTrigger value="report">Report</TabsTrigger>
          </TabsList>
          <TabsContent value="orders">
            <div className="space-y-3">
              {orders.map((o) => (
                <Card key={o.id} className="p-4">
                  <div className="flex justify-between items-start">
                    <div>
                      <div className="font-semibold">{o.vendor?.business_name || o.vendor?.name}</div>
                      <div className="text-sm text-muted-foreground">{new Date(o.created_at).toLocaleString()}</div>
                      <div className="text-xs text-muted-foreground mt-1">Code: <span className="font-mono">{o.tracking_code}</span></div>
                    </div>
                    <Badge>{o.status}</Badge>
                  </div>
                  <div className="mt-3 text-sm space-y-1">
                    {o.items?.map((it: any) => (
                      <div key={it.id} className={`flex justify-between ${it.unavailable ? "text-destructive line-through" : ""}`}>
                        <span>{it.quantity} {it.unit} × {it.product_name}</span>
                        <span>{it.total} RWF</span>
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 pt-3 border-t text-sm space-y-1">
                    {o.delivery_location && <div><span className="text-muted-foreground">Deliver to:</span> {o.delivery_location}</div>}
                    <div className="flex justify-between"><span>Subtotal</span><span>{o.subtotal} RWF</span></div>
                    <div className="flex justify-between"><span>Transport</span><span>{o.transport} RWF</span></div>
                    <div className="flex justify-between"><span>Commission</span><span>{o.commission} RWF</span></div>
                    <div className="flex justify-between font-semibold border-t pt-1"><span>Total paid</span><span>{o.total_paid} RWF</span></div>
                    {o.refund_amount > 0 && (
                      <div className="flex justify-between text-destructive"><span>Refunded</span><span>{o.refund_amount} RWF</span></div>
                    )}
                  </div>
                </Card>
              ))}
              {searched && orders.length === 0 && !loading && (
                <p className="text-center text-muted-foreground py-8">No orders found.</p>
              )}
            </div>
          </TabsContent>
          <TabsContent value="report">
            <VillageTransactionsReport
              scope={{ buyerPhone: knownPhone }}
              title="My Purchase Report"
              preloadedOrders={orders.map((o) => ({
                ...o,
                village_vendors: o.vendor,
                village_order_items: o.items || [],
              }))}
            />
          </TabsContent>
        </Tabs>
      ) : (
        <div className="space-y-3">
          {orders.map((o) => (
            <Card key={o.id} className="p-4">
              <div className="flex justify-between items-start">
                <div>
                  <div className="font-semibold">{o.vendor?.business_name || o.vendor?.name}</div>
                  <div className="text-sm text-muted-foreground">{new Date(o.created_at).toLocaleString()}</div>
                  <div className="text-xs text-muted-foreground mt-1">Code: <span className="font-mono">{o.tracking_code}</span></div>
                </div>
                <Badge>{o.status}</Badge>
              </div>
              <div className="mt-3 text-sm space-y-1">
                {o.items?.map((it: any) => (
                  <div key={it.id} className={`flex justify-between ${it.unavailable ? "text-destructive line-through" : ""}`}>
                    <span>{it.quantity} {it.unit} × {it.product_name}</span>
                    <span>{it.total} RWF</span>
                  </div>
                ))}
              </div>
              <div className="mt-3 pt-3 border-t text-sm space-y-1">
                <div className="flex justify-between font-semibold border-t pt-1"><span>Total paid</span><span>{o.total_paid} RWF</span></div>
              </div>
            </Card>
          ))}
          {searched && orders.length === 0 && !loading && (
            <p className="text-center text-muted-foreground py-8">No orders found.</p>
          )}
        </div>
      )}
    </VillageBuyerLayout>
  );
};

export default VillageTrack;
