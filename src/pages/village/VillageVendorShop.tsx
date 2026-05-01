import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ArrowLeft, Plus, Trash2, ShoppingBag } from "lucide-react";
import { useVillageCart } from "@/contexts/VillageCartContext";
import { toast } from "sonner";

const VillageVendorShop = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const cart = useVillageCart();
  const [vendor, setVendor] = useState<any>(null);
  const [products, setProducts] = useState<any[]>([]);
  const [qtyMap, setQtyMap] = useState<Record<string, number>>({});

  useEffect(() => {
    if (!id) return;
    supabase.from("village_vendors").select("*").eq("id", id).maybeSingle().then(({ data }) => setVendor(data));
    supabase.from("village_vendor_products")
      .select("*, village_products(name, image_url)")
      .eq("vendor_id", id)
      .eq("available", true)
      .then(({ data }) => setProducts(data || []));
  }, [id]);

  const addToCart = (vp: any) => {
    const qty = qtyMap[vp.id] || 1;
    if (qty <= 0) return;
    cart.addItem(id!, {
      product_id: vp.product_id,
      product_name: vp.village_products?.name || "Item",
      unit: vp.unit,
      quantity: qty,
      unit_price: vp.price,
    });
    toast.success("Added to order");
    setQtyMap((m) => ({ ...m, [vp.id]: 1 }));
  };

  const isOtherVendor = cart.vendor_id && cart.vendor_id !== id;

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="container py-8 max-w-3xl pb-32">
        <Button asChild variant="outline" size="sm" className="mb-4">
          <Link to="/village"><ArrowLeft className="mr-2 h-4 w-4" /> Back</Link>
        </Button>
        {vendor && (
          <div className="mb-6">
            <h1 className="text-2xl font-bold">{vendor.business_name || vendor.name}</h1>
            <p className="text-sm text-muted-foreground">{vendor.phone}</p>
          </div>
        )}

        {isOtherVendor && (
          <Card className="p-3 mb-4 bg-amber-50 border-amber-200 text-sm">
            You have items from another vendor. Adding here will replace your cart.
          </Card>
        )}

        <h2 className="font-semibold mb-3">Products</h2>
        <div className="grid gap-3">
          {products.map((vp) => (
            <Card key={vp.id} className="p-3 flex items-center gap-3">
              <div className="flex-1">
                <div className="font-medium">{vp.village_products?.name}</div>
                <div className="text-sm text-muted-foreground">{vp.price} RWF / {vp.unit}</div>
              </div>
              <Input
                type="number"
                min={1}
                step="0.1"
                value={qtyMap[vp.id] || 1}
                onChange={(e) => setQtyMap((m) => ({ ...m, [vp.id]: Number(e.target.value) }))}
                className="w-20"
              />
              <Button size="sm" onClick={() => addToCart(vp)}><Plus className="h-4 w-4" /></Button>
            </Card>
          ))}
          {products.length === 0 && <p className="text-center text-muted-foreground py-8">No products listed.</p>}
        </div>

        {cart.items.length > 0 && cart.vendor_id === id && (
          <Card className="p-4 mt-6">
            <h3 className="font-semibold mb-2">Your Order ({cart.items.length})</h3>
            <div className="space-y-2 text-sm">
              {cart.items.map((it, i) => (
                <div key={i} className="flex items-center justify-between">
                  <span>{it.quantity} {it.unit} × {it.product_name} = {it.quantity * it.unit_price} RWF</span>
                  <Button variant="ghost" size="sm" onClick={() => cart.removeItem(i)}><Trash2 className="h-4 w-4" /></Button>
                </div>
              ))}
            </div>
          </Card>
        )}
      </main>

      {cart.items.length > 0 && cart.vendor_id === id && (
        <div className="fixed bottom-0 left-0 right-0 bg-background border-t p-4 z-40">
          <div className="container max-w-3xl flex gap-2">
            <Button className="flex-1" onClick={() => navigate("/village/checkout")}>
              <ShoppingBag className="mr-2 h-4 w-4" /> Send Order ({cart.items.reduce((s, i) => s + i.quantity * i.unit_price, 0)} RWF)
            </Button>
          </div>
        </div>
      )}
      <Footer />
    </div>
  );
};

export default VillageVendorShop;
