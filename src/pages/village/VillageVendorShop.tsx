import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Plus, Trash2, ShoppingBag, Store, Phone, BarChart3, Check } from "lucide-react";
import { useVillageCart } from "@/contexts/VillageCartContext";
import { toast } from "sonner";
import VillageBuyerLayout from "@/components/village/VillageBuyerLayout";
import VillageProductCompare from "@/components/village/VillageProductCompare";

type Vendor = {
  id: string;
  name: string;
  business_name: string | null;
  phone: string;
  business_area_id: string;
};

type VendorProduct = {
  id: string;
  vendor_id: string;
  product_id: string;
  unit: string;
  price: number;
  discount_amount: number;
  available: boolean;
  village_products?: { name: string; image_url?: string | null };
};

const effectivePrice = (p: VendorProduct) => Math.max(0, p.price - (p.discount_amount || 0));

const VillageVendorShop = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const cart = useVillageCart();
  const [vendor, setVendor] = useState<Vendor | null>(null);
  const [siblingVendors, setSiblingVendors] = useState<Vendor[]>([]);
  const [products, setProducts] = useState<VendorProduct[]>([]);
  const [qtyMap, setQtyMap] = useState<Record<string, number>>({});
  const [compareProductId, setCompareProductId] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    (async () => {
      const { data: v } = await supabase
        .from("village_vendors")
        .select("id,name,business_name,phone,business_area_id")
        .eq("id", id)
        .maybeSingle();
      setVendor(v as Vendor | null);
      if (v) {
        const { data: siblings } = await supabase
          .from("village_vendors")
          .select("id,name,business_name,phone,business_area_id")
          .eq("business_area_id", v.business_area_id)
          .eq("blocked", false)
          .order("name");
        setSiblingVendors((siblings || []) as Vendor[]);
      }
      const { data: p } = await supabase
        .from("village_vendor_products")
        .select("id,vendor_id,product_id,unit,price,discount_amount,available, village_products(name, image_url)")
        .eq("vendor_id", id)
        .eq("available", true);
      setProducts((p || []) as VendorProduct[]);
    })();
  }, [id]);

  const otherVendors = useMemo(() => siblingVendors.filter((v) => v.id !== id), [siblingVendors, id]);

  const addToCart = (vp: VendorProduct) => {
    const qty = qtyMap[vp.id] || 1;
    if (qty <= 0) return;
    cart.addItem(id!, {
      product_id: vp.product_id,
      product_name: vp.village_products?.name || "Item",
      unit: vp.unit,
      quantity: qty,
      unit_price: effectivePrice(vp),
    });
    toast.success("Added to order");
    setQtyMap((m) => ({ ...m, [vp.id]: 1 }));
  };

  const isOtherVendor = cart.vendor_id && cart.vendor_id !== id;
  const cartTotal = cart.items.reduce((s, i) => s + i.quantity * i.unit_price, 0);

  return (
    <VillageBuyerLayout
      back={{ to: vendor ? `/village/vendors?area=${vendor.business_area_id}` : "/village", label: "Back to vendors" }}
      contentMaxWidth="max-w-6xl"
    >
      <div className="grid lg:grid-cols-[260px_1fr] gap-6 pb-32">
        {/* LEFT: other vendors */}
        <aside className="lg:sticky lg:top-20 lg:self-start">
          <h3 className="text-sm font-semibold mb-2 flex items-center gap-2">
            <Store className="h-4 w-4" /> Other vendors here
          </h3>
          <div className="space-y-2 max-h-[60vh] overflow-y-auto pr-1">
            {otherVendors.length === 0 && (
              <p className="text-xs text-muted-foreground">No other vendors in this area.</p>
            )}
            {otherVendors.map((v) => (
              <Card
                key={v.id}
                className="p-3 cursor-pointer hover:bg-accent/40 transition"
                onClick={() => navigate(`/village/vendors/${v.id}`)}
              >
                <div className="font-medium text-sm truncate">{v.business_name || v.name}</div>
                <div className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                  <Phone className="h-3 w-3" /> {v.phone}
                </div>
              </Card>
            ))}
          </div>
        </aside>

        {/* RIGHT: vendor + products */}
        <div className="min-w-0">
          {vendor && (
            <Card className="p-4 mb-4">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <h1 className="text-xl font-bold">{vendor.business_name || vendor.name}</h1>
                  <div className="text-sm text-muted-foreground flex items-center gap-1 mt-0.5">
                    <Phone className="h-3 w-3" /> {vendor.phone}
                  </div>
                </div>
                <Badge variant="secondary">{products.length} products</Badge>
              </div>
            </Card>
          )}

          {isOtherVendor && (
            <Card className="p-3 mb-4 bg-amber-50 border-amber-200 text-sm dark:bg-amber-950/30 dark:border-amber-900">
              You have items from another vendor. Adding here will replace your cart.
            </Card>
          )}

          <h2 className="font-semibold mb-3">Products</h2>
          <div className="grid sm:grid-cols-2 gap-3">
            {products.map((vp) => {
              const eff = effectivePrice(vp);
              const hasDiscount = (vp.discount_amount || 0) > 0;
              return (
                <Card key={vp.id} className="p-3 flex flex-col gap-2">
                  <div className="flex justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-medium truncate">{vp.village_products?.name}</div>
                      <div className="text-xs text-muted-foreground">Unit: {vp.unit}</div>
                    </div>
                    <div className="text-right shrink-0">
                      {hasDiscount && (
                        <div className="text-xs text-muted-foreground line-through">{vp.price} RWF</div>
                      )}
                      <div className="font-bold text-primary">{eff} RWF</div>
                      {hasDiscount && (
                        <Badge variant="destructive" className="mt-0.5 text-[10px]">-{vp.discount_amount}</Badge>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 mt-auto">
                    <Input
                      type="number"
                      min={1}
                      step="0.1"
                      value={qtyMap[vp.id] || 1}
                      onChange={(e) => setQtyMap((m) => ({ ...m, [vp.id]: Number(e.target.value) }))}
                      className="w-20 h-9"
                    />
                    <Button size="sm" onClick={() => addToCart(vp)} className="flex-1">
                      <Plus className="h-4 w-4 mr-1" /> Add
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setCompareProductId(vp.product_id)} title="Compare">
                      <BarChart3 className="h-4 w-4" />
                    </Button>
                  </div>
                </Card>
              );
            })}
            {products.length === 0 && (
              <p className="col-span-full text-center text-muted-foreground py-8">No products listed.</p>
            )}
          </div>

          {cart.items.length > 0 && cart.vendor_id === id && (
            <Card className="p-4 mt-6">
              <h3 className="font-semibold mb-2 flex items-center gap-2">
                <Check className="h-4 w-4 text-primary" />
                Your Order ({cart.items.length})
              </h3>
              <div className="space-y-2 text-sm">
                {cart.items.map((it, i) => (
                  <div key={i} className="flex items-center justify-between">
                    <span>{it.quantity} {it.unit} × {it.product_name} = {it.quantity * it.unit_price} RWF</span>
                    <Button variant="ghost" size="sm" onClick={() => cart.removeItem(i)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      </div>

      {cart.items.length > 0 && cart.vendor_id === id && (
        <div className="fixed bottom-0 left-0 right-0 bg-background border-t p-4 z-40 lg:left-1/2">
          <div className="mx-auto max-w-6xl flex gap-2">
            <Button className="flex-1" onClick={() => navigate("/village/checkout")}>
              <ShoppingBag className="mr-2 h-4 w-4" /> Send Order ({cartTotal} RWF)
            </Button>
          </div>
        </div>
      )}

      {compareProductId && vendor && (
        <VillageProductCompare
          productId={compareProductId}
          businessAreaId={vendor.business_area_id}
          currentVendorId={vendor.id}
          onClose={() => setCompareProductId(null)}
          onPick={(vendorId) => {
            setCompareProductId(null);
            if (vendorId !== vendor.id) navigate(`/village/vendors/${vendorId}`);
          }}
        />
      )}
    </VillageBuyerLayout>
  );
};

export default VillageVendorShop;
