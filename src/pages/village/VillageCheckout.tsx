import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ArrowLeft, Send } from "lucide-react";
import { useVillageCart } from "@/contexts/VillageCartContext";
import { useAuth } from "@/contexts/AuthContext";
import { useVillageSettings } from "@/hooks/useVillageSettings";
import { toast } from "sonner";

const VillageCheckout = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const cart = useVillageCart();
  const { settings } = useVillageSettings();
  const [vendor, setVendor] = useState<any>(null);
  const [area, setArea] = useState<any>(null);
  const [sector, setSector] = useState<any>(null);
  const [district, setDistrict] = useState<any>(null);
  const [buyerName, setBuyerName] = useState("");
  const [buyerPhone, setBuyerPhone] = useState("");
  const [paid, setPaid] = useState<number | "">("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!cart.vendor_id) return;
    (async () => {
      const { data: v } = await supabase.from("village_vendors").select("*").eq("id", cart.vendor_id).maybeSingle();
      setVendor(v);
      if (v) {
        const { data: a } = await supabase.from("village_business_areas").select("*").eq("id", v.business_area_id).maybeSingle();
        setArea(a);
        if (a) {
          const { data: s } = await supabase.from("village_sectors").select("*").eq("id", a.sector_id).maybeSingle();
          setSector(s);
          if (s) {
            const { data: d } = await supabase.from("village_districts").select("*").eq("id", s.district_id).maybeSingle();
            setDistrict(d);
          }
        }
      }
    })();
  }, [cart.vendor_id]);

  useEffect(() => {
    if (user?.email && !buyerName) {
      supabase.from("profiles").select("full_name, phone").eq("user_id", user.id).maybeSingle().then(({ data }) => {
        if (data?.full_name) setBuyerName(data.full_name);
        if (data?.phone) setBuyerPhone(data.phone);
      });
    }
  }, [user]);

  const subtotal = useMemo(() => cart.items.reduce((s, it) => s + it.quantity * it.unit_price, 0), [cart.items]);
  const transport = area?.transport_cost || 0;
  const commission = useMemo(() => Math.round((subtotal * (Number(vendor?.commission_percent) || 0)) / 100), [subtotal, vendor]);
  const grandTotal = subtotal + transport + commission;

  const buildMessage = () => {
    const itemsText = cart.items
      .map((it, i) => `${i + 1}. ${it.product_name} ${it.quantity}${it.unit} × ${it.unit_price} = ${it.quantity * it.unit_price}`)
      .join("\n");
    const tpl = settings.whatsapp_template || "";
    return tpl
      .replace("{buyer_name}", buyerName)
      .replace("{buyer_phone}", buyerPhone)
      .replace("{items}", itemsText)
      .replace("{subtotal}", String(subtotal))
      .replace("{transport}", String(transport))
      .replace("{commission}", String(commission))
      .replace("{total_paid}", String(grandTotal));
  };

  const normalizePhone = (raw: string) => {
    let phone = (raw || "").replace(/\D/g, "");
    if (phone.startsWith("00")) phone = phone.slice(2);
    if (phone.startsWith("0")) phone = "250" + phone.slice(1);
    if (phone.length === 9) phone = "250" + phone;
    return phone;
  };

  const submit = async () => {
    if (!buyerName.trim() || !buyerPhone.trim()) return toast.error("Enter your name and phone");
    if (Number(paid) !== grandTotal) return toast.error(`Paid amount must be exactly ${grandTotal} RWF`);
    if (!vendor) return;

    // Open the WhatsApp tab synchronously to preserve the user gesture
    // (browsers block window.open after awaits). We update the URL after the order is saved.
    const waWindow = window.open("about:blank", "_blank", "noopener,noreferrer");

    setSubmitting(true);
    try {
      const { data: order, error } = await supabase.from("village_orders").insert({
        buyer_user_id: user?.id || null,
        buyer_name: buyerName.trim(),
        buyer_phone: buyerPhone.trim(),
        vendor_id: vendor.id,
        business_area_id: area.id,
        sector_id: sector.id,
        district_id: district.id,
        subtotal, transport, commission,
        total_paid: Number(paid),
      }).select().single();
      if (error) throw error;

      const items = cart.items.map((it) => ({
        order_id: order.id,
        product_id: it.product_id,
        product_name: it.product_name,
        unit: it.unit,
        quantity: it.quantity,
        unit_price: it.unit_price,
        total: it.quantity * it.unit_price,
      }));
      const { error: e2 } = await supabase.from("village_order_items").insert(items);
      if (e2) throw e2;

      let phone = (vendor.phone || "").replace(/\D/g, "");
      if (phone.startsWith("00")) phone = phone.slice(2);
      if (phone.startsWith("0")) phone = "250" + phone.slice(1);
      if (phone.length === 9) phone = "250" + phone;
      const url = `https://wa.me/${phone}?text=${encodeURIComponent(buildMessage())}`;
      const win = window.open(url, "_blank", "noopener,noreferrer");
      if (!win) {
        toast.error("Unable to open WhatsApp. Please check your browser settings or try again.");
      } else {
        toast.success("Order sent to vendor via WhatsApp");
      }
      cart.clear();
      navigate("/village/my-orders");
    } catch (e: any) {
      toast.error(e.message || "Failed to submit order");
    } finally {
      setSubmitting(false);
    }
  };

  if (cart.items.length === 0) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <main className="container py-20 text-center">
          <p>Your cart is empty.</p>
          <Button asChild className="mt-4"><Link to="/village">Start shopping</Link></Button>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="container py-8 max-w-2xl">
        <Button asChild variant="outline" size="sm" className="mb-4">
          <Link to={`/village/vendors/${cart.vendor_id}`}><ArrowLeft className="mr-2 h-4 w-4" /> Back</Link>
        </Button>
        <h1 className="text-2xl font-bold mb-6">Confirm Order</h1>

        <Card className="p-4 mb-4">
          <h3 className="font-semibold mb-2">Items</h3>
          {cart.items.map((it, i) => (
            <div key={i} className="flex justify-between text-sm py-1">
              <span>{i + 1}. {it.product_name} ({it.quantity}{it.unit})</span>
              <span>{it.quantity * it.unit_price} RWF</span>
            </div>
          ))}
          <div className="border-t mt-2 pt-2 space-y-1 text-sm">
            <div className="flex justify-between"><span>Subtotal</span><span>{subtotal} RWF</span></div>
            <div className="flex justify-between"><span>Transport</span><span>{transport} RWF</span></div>
            <div className="flex justify-between"><span>Commission ({vendor?.commission_percent}%)</span><span>{commission} RWF</span></div>
            <div className="flex justify-between font-bold text-base border-t pt-2"><span>Total</span><span>{grandTotal} RWF</span></div>
          </div>
        </Card>

        <Card className="p-4 mb-4 space-y-3">
          <h3 className="font-semibold">Your details</h3>
          <Input placeholder="Full name" value={buyerName} onChange={(e) => setBuyerName(e.target.value)} maxLength={100} />
          <Input placeholder="Phone number" value={buyerPhone} onChange={(e) => setBuyerPhone(e.target.value)} maxLength={20} />
          <div>
            <label className="text-sm font-medium">Total amount paid (must equal {grandTotal} RWF)</label>
            <Input type="number" placeholder={String(grandTotal)} value={paid} onChange={(e) => setPaid(e.target.value === "" ? "" : Number(e.target.value))} />
          </div>
        </Card>

        <Button className="w-full" size="lg" onClick={submit} disabled={submitting}>
          <Send className="mr-2 h-4 w-4" /> Send Order via WhatsApp
        </Button>
      </main>
      <Footer />
    </div>
  );
};

export default VillageCheckout;
