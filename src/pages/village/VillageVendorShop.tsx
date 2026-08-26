import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Plus, Minus, ShoppingCart, Store, Phone, BarChart3, ChevronRight, Link as LinkIcon, Search, Trash2, X } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useVillageCart } from "@/contexts/VillageCartContext";
import { toast } from "sonner";
import VillageBuyerLayout from "@/components/village/VillageBuyerLayout";
import VillageProductCompare from "@/components/village/VillageProductCompare";
import VillageCartSheet from "@/components/village/VillageCartSheet";
import { vendorPricingFromRow, embeddedDisplayPrice } from "@/lib/village-pricing";

type Vendor = {
  id: string;
  name: string;
  business_name: string | null;
  phone: string;
  business_area_id: string;
  banner_url?: string | null;
  image_url?: string | null;
};

type BusinessArea = { id: string; name: string };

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

const baseEffective = (p: VendorProduct) => Math.max(0, p.price - (p.discount_amount || 0));

const VillageVendorShop = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const cart = useVillageCart();
  const [vendor, setVendor] = useState<Vendor | null>(null);
  const [businessArea, setBusinessArea] = useState<BusinessArea | null>(null);
  const [siblingVendors, setSiblingVendors] = useState<Vendor[]>([]);
  const [products, setProducts] = useState<VendorProduct[]>([]);
  const [compareProductId, setCompareProductId] = useState<string | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [shopsOpen, setShopsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<"name" | "price-asc" | "price-desc" | "discount">("name");

  useEffect(() => {
    if (!id) return;
    (async () => {
      const { data: v } = await supabase
        .from("village_vendors")
        .select("id,business_area_id,name,business_name,phone,commission_percent,blocked,created_at,updated_at,transport_mode,transport_fixed_amount,transport_free_above,transport_rules,commission_mode,commission_payer,commission_fixed_amount,commission_rules,commission_buyer_share,commission_vendor_share")
        .eq("id", id)
        .maybeSingle();
      setVendor(v as Vendor | null);
      if (v) {
        const [{ data: siblings }, { data: area }] = await Promise.all([
          supabase
            .from("village_vendors")
            .select("id,name,business_name,phone,business_area_id")
            .eq("business_area_id", (v as any).business_area_id)
            .eq("blocked", false)
            .order("name"),
          supabase
            .from("village_business_areas")
            .select("id,name")
            .eq("id", (v as any).business_area_id)
            .maybeSingle(),
        ]);
        setSiblingVendors((siblings || []) as Vendor[]);
        setBusinessArea((area as BusinessArea) || null);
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

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = q
      ? products.filter((p) => (p.village_products?.name || "").toLowerCase().includes(q) || p.unit.toLowerCase().includes(q))
      : products.slice();
    switch (sortBy) {
      case "price-asc": list.sort((a, b) => baseEffective(a) - baseEffective(b)); break;
      case "price-desc": list.sort((a, b) => baseEffective(b) - baseEffective(a)); break;
      case "discount": list.sort((a, b) => (b.discount_amount || 0) - (a.discount_amount || 0)); break;
      default: list.sort((a, b) => (a.village_products?.name || "").localeCompare(b.village_products?.name || ""));
    }
    return list;
  }, [products, search, sortBy]);

  // Quick lookup: how many of each vendor_product (independent line) are in cart
  const cartQtyByVendorProduct = useMemo(() => {
    const map: Record<string, { idx: number; qty: number }> = {};
    if (cart.vendor_id === id) {
      cart.items.forEach((it, idx) => {
        if (it.vendor_product_id) {
          map[it.vendor_product_id] = { idx, qty: it.quantity };
        }
      });
    }
    return map;
  }, [cart.items, cart.vendor_id, id]);

  const isOtherVendor = !!cart.vendor_id && cart.vendor_id !== id;

  const pricingCfg = useMemo(() => vendorPricingFromRow(vendor || {}), [vendor]);
  const buyerPrice = (vp: VendorProduct) => embeddedDisplayPrice(pricingCfg, baseEffective(vp));

  const addOne = (vp: VendorProduct) => {
    if (isOtherVendor) {
      cart.clear();
    }
    const existing = cart.vendor_id === id ? cartQtyByVendorProduct[vp.id] : undefined;
    if (existing) {
      cart.setQuantity(existing.idx, existing.qty + 1);
    } else {
      cart.addItem(id!, {
        product_id: vp.product_id,
        vendor_product_id: vp.id,
        product_name: vp.village_products?.name || "Item",
        unit: vp.unit,
        quantity: 1,
        unit_price: buyerPrice(vp),
        image_url: vp.village_products?.image_url || null,
      });
    }
    toast.success("Added to cart", { duration: 1200 });
  };

  const removeOne = (vp: VendorProduct) => {
    const existing = cartQtyByVendorProduct[vp.id];
    if (!existing) return;
    if (existing.qty <= 1) {
      cart.removeItem(existing.idx);
    } else {
      cart.setQuantity(existing.idx, existing.qty - 1);
    }
  };


  const cartItemsCount = cart.vendor_id === id ? cart.items.length : 0;
  const cartTotal = cart.vendor_id === id ? cart.items.reduce((s, i) => s + i.quantity * i.unit_price, 0) : 0;

  return (
    <VillageBuyerLayout
      back={{ to: vendor ? `/village/vendors?area=${vendor.business_area_id}` : "/village", label: "Catalog" }}
      contentMaxWidth="max-w-none"
      fullWidth
      rightHeader={
        cartItemsCount > 0 ? (
          <button
            onClick={() => setCartOpen(true)}
            aria-label="Open cart"
            className="relative flex h-9 w-9 items-center justify-center rounded-full hover:bg-muted"
          >
            <ShoppingCart className="h-5 w-5" />
            <span className="absolute -top-0.5 -right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[11px] font-bold text-primary-foreground">
              {cartItemsCount}
            </span>
          </button>
        ) : null
      }
    >
      <div className="grid lg:grid-cols-[280px_1fr] gap-6 pb-10">
        {/* LEFT: title + all shops in business center (desktop only) */}
        <aside className="hidden lg:block lg:sticky lg:top-20 lg:self-start space-y-4">
          <div className="rounded-2xl border bg-gradient-to-br from-primary/10 via-card to-card p-5 shadow-sm">
            <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-foreground">
              Village Shopping
            </h1>
            <p className="mt-1 text-sm font-medium text-primary">Powered by Soko Fresh</p>
          </div>
          <div className="rounded-2xl border bg-card p-4">
            <div className="mb-3">
              <h2 className="text-sm font-bold uppercase tracking-wide text-muted-foreground">Other Shops</h2>
              <p className="text-xs text-muted-foreground">Business Centre</p>
              <p className="text-base font-semibold text-foreground truncate">{businessArea?.name || "Business centre"}</p>
            </div>
            <div className="space-y-2 lg:max-h-[60vh] lg:overflow-y-auto pr-1">
              {siblingVendors.length === 0 && (
                <p className="text-xs text-muted-foreground">No shops in this area.</p>
              )}
              {siblingVendors.map((v) => {
                const active = v.id === id;
                return (
                  <Card
                    key={v.id}
                    className={`p-3 cursor-pointer transition ${active ? "border-primary bg-primary/10" : "hover:bg-accent/40"}`}
                    onClick={() => !active && navigate(`/village/vendors/${v.id}`)}
                  >
                    <div className="font-medium text-sm truncate">{v.business_name || v.name}</div>
                    <div className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                      <Phone className="h-3 w-3" /> {v.phone}
                    </div>
                  </Card>
                );
              })}
            </div>
          </div>
        </aside>

        {/* Mobile: shops bottom sheet */}
        <Sheet open={shopsOpen} onOpenChange={setShopsOpen}>
          <SheetContent side="bottom" className="lg:hidden max-h-[80vh] overflow-y-auto rounded-t-2xl">
            <SheetHeader>
              <SheetTitle className="flex items-center gap-2"><Store className="h-4 w-4" /> Other Shops · {businessArea?.name || "this area"}</SheetTitle>
            </SheetHeader>
            <div className="space-y-2 mt-4">
              {siblingVendors.length === 0 && (
                <p className="text-xs text-muted-foreground">No shops in this area.</p>
              )}
              {siblingVendors.map((v) => {
                const active = v.id === id;
                return (
                  <Card
                    key={v.id}
                    className={`p-3 cursor-pointer transition ${active ? "border-primary bg-primary/10" : "hover:bg-accent/40"}`}
                    onClick={() => {
                      setShopsOpen(false);
                      if (!active) navigate(`/village/vendors/${v.id}`);
                    }}
                  >
                    <div className="font-medium text-sm truncate">{v.business_name || v.name}</div>
                    <div className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                      <Phone className="h-3 w-3" /> {v.phone}
                    </div>
                  </Card>
                );
              })}
            </div>
          </SheetContent>
        </Sheet>

        {/* RIGHT: vendor + products */}
        <div className="min-w-0">
          {/* Vendor hero banner */}
          {vendor && (
            <div className="relative -mx-4 sm:-mx-6 mb-4 h-44 sm:h-52 overflow-hidden">
              {vendor.banner_url || vendor.image_url ? (
                <img
                  src={vendor.banner_url || vendor.image_url || ""}
                  alt={vendor.business_name || vendor.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="h-full w-full bg-gradient-to-br from-primary/30 to-primary/10 flex items-center justify-center">
                  <Store className="h-16 w-16 text-primary/50" />
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/20 to-transparent" />
              <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between gap-2">
                <h1 className="text-2xl sm:text-3xl font-extrabold text-white drop-shadow-md flex items-center gap-1">
                  {vendor.business_name || vendor.name}
                  <ChevronRight className="h-6 w-6 opacity-80" />
                </h1>
              </div>
            </div>
          )}

          {/* Phone strip (mobile) */}
          {vendor && (
            <div className="flex items-center justify-between mb-4 text-sm text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <Phone className="h-3.5 w-3.5" /> {vendor.phone}
              </span>
              <Badge variant="secondary">{products.length} products</Badge>
            </div>
          )}

          {isOtherVendor && (
            <Card className="p-3 mb-4 bg-amber-50 border-amber-200 text-sm dark:bg-amber-950/30 dark:border-amber-900">
              You have items from another vendor. Adding here will replace your cart.
            </Card>
          )}

          {/* Action row: Other Shops (mobile) + compact View cart */}
          <div className="mb-4 flex items-center gap-2 flex-wrap">
            <Button
              variant="outline"
              size="sm"
              className="lg:hidden gap-1.5 rounded-full"
              onClick={() => setShopsOpen(true)}
            >
              <Store className="h-4 w-4" /> Other Shops
            </Button>
            {cartItemsCount > 0 && (
              <>
                <Button
                  size="sm"
                  className="rounded-full gap-1.5"
                  onClick={() => setCartOpen(true)}
                >
                  <ShoppingCart className="h-4 w-4" />
                  Cart ({cartItemsCount})
                  <span className="opacity-90">·</span>
                  <span>RWF {cartTotal.toLocaleString()}</span>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  aria-label="Clear cart"
                  className="h-9 w-9 rounded-full shrink-0 p-0"
                  onClick={() => {
                    if (confirm("Clear all items from your cart?")) {
                      cart.clear();
                      toast.success("Cart cleared");
                    }
                  }}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </>
            )}
          </div>

          {/* Search + sort + section heading */}
          <div className="mb-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base sm:text-lg font-bold text-foreground">Products</h2>
              <span className="text-xs text-muted-foreground">{filteredProducts.length} of {products.length}</span>
            </div>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search products…"
                  className="pl-9 pr-9 h-10 rounded-full"
                />
                {search && (
                  <button
                    onClick={() => setSearch("")}
                    aria-label="Clear search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 flex h-6 w-6 items-center justify-center rounded-full hover:bg-muted"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="h-10 rounded-full border bg-background px-3 text-sm font-medium"
              >
                <option value="name">Name</option>
                <option value="price-asc">Price ↑</option>
                <option value="price-desc">Price ↓</option>
                <option value="discount">Discount</option>
              </select>
            </div>
          </div>

          {/* Product list — attractive 2-col grid on mobile, with hover info */}
          <ul className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
            {filteredProducts.map((vp) => {
              const base = baseEffective(vp);
              const display = buyerPrice(vp);
              const hasDiscount = (vp.discount_amount || 0) > 0;
              const discountPct = hasDiscount && vp.price > 0 ? Math.round((vp.discount_amount / vp.price) * 100) : 0;
              const inCart = cartQtyByVendorProduct[vp.id];
              const qtyInCart = inCart?.qty || 0;
              const isEmbedded = pricingCfg.commission_payer === "embedded";
              return (
                <li
                  key={vp.id}
                  className="group relative flex flex-col rounded-2xl border bg-card overflow-hidden shadow-sm hover:shadow-lg hover:-translate-y-0.5 hover:border-primary/50 transition-all"
                >
                  {/* Image */}
                  <div className="relative aspect-square w-full overflow-hidden bg-muted">
                    {vp.village_products?.image_url ? (
                      <img
                        src={vp.village_products.image_url}
                        alt={vp.village_products?.name || "Product"}
                        className="h-full w-full object-cover group-hover:scale-110 transition-transform duration-500"
                        loading="lazy"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-4xl">🛒</div>
                    )}
                    {hasDiscount && (
                      <span className="absolute top-1.5 left-1.5 rounded-md bg-destructive px-1.5 py-0.5 text-[10px] font-bold text-destructive-foreground shadow">
                        -{discountPct}%
                      </span>
                    )}
                    <Badge variant="secondary" className="absolute top-1.5 right-1.5 px-1.5 py-0 h-5 text-[10px] font-semibold backdrop-blur bg-background/80">
                      {vp.unit}
                    </Badge>
                    {/* Hover overlay with extra info */}
                    <div className="absolute inset-x-0 bottom-0 translate-y-full group-hover:translate-y-0 transition-transform duration-300 bg-gradient-to-t from-black/80 to-black/40 p-2 text-[11px] text-white space-y-0.5">
                      <p className="line-clamp-2 font-medium">{vp.village_products?.name}</p>
                      {hasDiscount && <p className="opacity-90">Save {vp.discount_amount.toLocaleString()} RWF</p>}
                      <button
                        onClick={(e) => { e.stopPropagation(); setCompareProductId(`${vp.product_id}|${vp.unit}`); }}
                        className="inline-flex items-center gap-1 mt-1 rounded-full bg-white/20 hover:bg-white/30 px-2 py-0.5 text-[10px] font-semibold"
                      >
                        <BarChart3 className="h-3 w-3" /> Compare
                      </button>
                    </div>
                  </div>

                  {/* Body */}
                  <div className="p-2.5 flex flex-col gap-1.5 flex-1">
                    <p className="font-semibold text-foreground text-[13px] sm:text-sm leading-tight line-clamp-2 min-h-[2.4em]">
                      {vp.village_products?.name}
                    </p>
                    <div className="flex items-baseline gap-1.5 flex-wrap">
                      <span className="text-base font-extrabold text-primary leading-none">
                        {display.toLocaleString()}
                      </span>
                      <span className="text-[10px] text-muted-foreground font-medium">RWF</span>
                      {hasDiscount && !isEmbedded && (
                        <span className="text-[10px] font-medium text-muted-foreground line-through">
                          {vp.price.toLocaleString()}
                        </span>
                      )}
                    </div>
                    {isEmbedded && (
                      <span className="text-[9px] text-muted-foreground italic -mt-0.5">all-inclusive</span>
                    )}

                    <div className="mt-auto flex items-center justify-between gap-1 pt-1">
                      <button
                        onClick={() => setCompareProductId(`${vp.product_id}|${vp.unit}`)}
                        className="hidden sm:inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/5 px-2 py-0.5 text-[10px] font-semibold text-primary hover:bg-primary/10 transition"
                      >
                        <BarChart3 className="h-3 w-3" /> Compare
                      </button>
                      {qtyInCart > 0 ? (
                        <div className="flex items-center gap-0.5 rounded-full bg-primary/10 p-0.5 ml-auto">
                          <button onClick={() => removeOne(vp)} aria-label="Decrease" className="flex h-7 w-7 items-center justify-center rounded-full bg-background hover:bg-muted">
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="min-w-5 text-center text-xs font-bold text-primary">{qtyInCart}</span>
                          <button onClick={() => addOne(vp)} aria-label="Increase" className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-primary-foreground hover:opacity-90">
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => addOne(vp)}
                          aria-label="Add to cart"
                          className="ml-auto flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground shadow hover:opacity-90 transition"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
          {filteredProducts.length === 0 && (
            <p className="text-center text-muted-foreground py-12">
              {products.length === 0 ? "No products listed." : "No products match your search."}
            </p>
          )}

        </div>
      </div>


      <VillageCartSheet open={cartOpen} onOpenChange={setCartOpen} />

      {compareProductId && vendor && (() => {
        const [pid, unit] = compareProductId.split("|");
        return (
          <VillageProductCompare
            productId={pid}
            unit={unit}
            businessAreaId={vendor.business_area_id}
            currentVendorId={vendor.id}
            onClose={() => setCompareProductId(null)}
            onPick={(vendorId) => {
              setCompareProductId(null);
              if (vendorId !== vendor.id) navigate(`/village/vendors/${vendorId}`);
            }}
          />
        );
      })()}
    </VillageBuyerLayout>
  );
};

export default VillageVendorShop;
