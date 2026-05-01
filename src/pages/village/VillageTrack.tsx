import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, Search } from "lucide-react";
import { toast } from "sonner";

const VillageTrack = () => {
  const [params, setParams] = useSearchParams();
  const [phone, setPhone] = useState(params.get("phone") || "");
  const [code, setCode] = useState(params.get("code") || "");
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);

  const search = async () => {
    if (!phone.trim() || !code.trim()) {
      toast.error("Enter both phone number and tracking code");
      return;
    }
    setLoading(true);
    setSearched(true);
    try {
      const { data, error } = await supabase.rpc("village_lookup_orders", {
        _phone: phone.trim(),
        _code: code.trim(),
      });
      if (error) throw error;
      const list = (data as any[]) || [];

      // Hydrate vendor + items for each order
      const withDetails = await Promise.all(list.map(async (o) => {
        const [{ data: items }, { data: vendor }] = await Promise.all([
          supabase.from("village_order_items").select("*").eq("order_id", o.id),
          supabase.from("village_vendors").select("name, business_name, phone").eq("id", o.vendor_id).maybeSingle(),
        ]);
        return { ...o, items: items || [], vendor };
      }));
      setOrders(withDetails);
      setParams({ phone: phone.trim(), code: code.trim() });
    } catch (e: any) {
      toast.error(e.message || "Lookup failed");
    } finally {
      setLoading(false);
    }
  };

  // Auto-search if both params are in the URL (e.g. user opened tracking link from WhatsApp)
  useEffect(() => {
    if (params.get("phone") && params.get("code") && !searched) {
      search();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="container py-8 max-w-3xl">
        <Button asChild variant="outline" size="sm" className="mb-4">
          <Link to="/village"><ArrowLeft className="mr-2 h-4 w-4" /> Back</Link>
        </Button>
        <h1 className="text-2xl font-bold mb-2">Track your orders</h1>
        <p className="text-sm text-muted-foreground mb-6">
          Enter the phone number you used at checkout and the tracking code from your WhatsApp confirmation.
        </p>

        <Card className="p-4 mb-6 space-y-3">
          <Input
            placeholder="Phone number used at checkout"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            maxLength={20}
          />
          <Input
            placeholder="Tracking code (e.g. AB12CD)"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            maxLength={12}
          />
          <Button onClick={search} disabled={loading} className="w-full">
            <Search className="mr-2 h-4 w-4" /> {loading ? "Searching…" : "Find my order"}
          </Button>
        </Card>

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
            <p className="text-center text-muted-foreground py-8">No orders found for that phone + code.</p>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default VillageTrack;
