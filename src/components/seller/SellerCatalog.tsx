import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Plus, X, Save, Search, Store, ChevronLeft, ChevronRight, Sparkles } from "lucide-react";

import SellerImageUpload, { deleteReplacedSellerImage, type UploadedImage } from "@/components/seller/SellerImageUpload";

const UNITS = ["kg", "g", "piece", "pack", "bunch", "tray", "liter", "ml", "bag"];
const PAGE_SIZE = 12;

interface Variation {
  unit: string; quantity: number; price: number;
  option_title?: string; option_description?: string; option_image?: string; option_image_public_id?: string | null;
}

interface Props {
  sellerId: string;
  onChanged?: () => void;
}

const SellerCatalog = ({ sellerId, onChanged }: Props) => {
  const [products, setProducts] = useState<any[]>([]);
  const [markets, setMarkets] = useState<any[]>([]);
  const [myListings, setMyListings] = useState<any[]>([]);
  const [recs, setRecs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  // Add-to-shop dialog
  const [target, setTarget] = useState<any>(null);
  const [marketId, setMarketId] = useState("");
  const [variations, setVariations] = useState<Variation[]>([{ unit: "kg", quantity: 1, price: 0 }]);
  const [selectedRecs, setSelectedRecs] = useState<string[]>([]);
  const [recSearch, setRecSearch] = useState("");
  const [saving, setSaving] = useState(false);

  // Recommendations-only dialog
  const [recTarget, setRecTarget] = useState<any>(null);

  const load = async () => {
    setLoading(true);
    const [pRes, mRes, lRes, rRes] = await Promise.all([
      supabase.from("products").select("id, name, image_url, description, category_id, categories(name)").order("name"),
      supabase.from("markets").select("id, name").order("name"),
      supabase.from("product_market_listings").select("id, product_id, market_id, status, closed").eq("seller_id", sellerId),
      (supabase as any).from("product_recommendations").select("*").eq("seller_id", sellerId),
    ]);
    setProducts(pRes.data || []);
    setMarkets(mRes.data || []);
    setMyListings(lRes.data || []);
    setRecs(rRes.data || []);
    setLoading(false);
  };

  useEffect(() => { load(); }, [sellerId]);

  const listingsByProduct = useMemo(() => {
    const map: Record<string, any[]> = {};
    myListings.forEach(l => { (map[l.product_id] ||= []).push(l); });
    return map;
  }, [myListings]);

  const filtered = useMemo(() => {
    const s = search.trim().toLowerCase();
    if (!s) return products;
    return products.filter(p =>
      p.name?.toLowerCase().includes(s) || (p as any).categories?.name?.toLowerCase().includes(s));
  }, [products, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pageItems = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const [sellerImage, setSellerImage] = useState<UploadedImage | null>(null);
  const openAdd = (product: any) => {
    setTarget(product);
    setSellerImage(null);
    const mine = listingsByProduct[product.id] || [];
    const free = markets.find(m => !mine.some(l => l.market_id === m.id));
    setMarketId(free?.id || "");
    setVariations([{ unit: "kg", quantity: 1, price: 0 }]);
    setSelectedRecs(recs.filter(r => r.product_id === product.id).map(r => r.recommended_product_id));
    setRecSearch("");
  };

  const openRecs = (product: any) => {
    setRecTarget(product);
    setSelectedRecs(recs.filter(r => r.product_id === product.id).map(r => r.recommended_product_id));
    setRecSearch("");
  };

  const updateVariation = (i: number, field: keyof Variation, value: any) =>
    setVariations(vs => vs.map((v, idx) => idx === i ? { ...v, [field]: value } : v));

  const saveRecommendations = async (productId: string) => {
    const existing = recs.filter(r => r.product_id === productId);
    const toRemove = existing.filter(r => !selectedRecs.includes(r.recommended_product_id));
    const toAdd = selectedRecs.filter(id => !existing.some(r => r.recommended_product_id === id));
    if (toRemove.length) {
      await (supabase as any).from("product_recommendations").delete().in("id", toRemove.map(r => r.id));
    }
    if (toAdd.length) {
      const { error } = await (supabase as any).from("product_recommendations").insert(
        toAdd.map(id => ({ product_id: productId, recommended_product_id: id, seller_id: sellerId }))
      );
      if (error) throw error;
    }
  };

  const handleSave = async () => {
    if (!target) return;
    if (!marketId) { toast.error("Choose a market"); return; }
    if (variations.some(v => !v.unit || v.quantity <= 0 || v.price <= 0)) {
      toast.error("Every price option needs a unit, quantity and price"); return;
    }
    setSaving(true);
    try {
      const existing = (listingsByProduct[target.id] || []).find(l => l.market_id === marketId);
      let listingId = existing?.id;
      if (!listingId) {
        const { data, error } = await supabase.from("product_market_listings").insert({
          product_id: target.id, market_id: marketId, seller_id: sellerId, status: "active",
        }).select("id").single();
        if (error) throw error;
        listingId = data.id;
      }
      if (sellerImage) {
        const { data: prev } = await (supabase as any).from("product_market_listings")
          .select("seller_image_public_id").eq("id", listingId).maybeSingle();
        const { error: imgErr } = await (supabase as any).from("product_market_listings")
          .update({ seller_image_url: sellerImage.url, seller_image_public_id: sellerImage.public_id })
          .eq("id", listingId);
        if (imgErr) throw imgErr;
        if (prev?.seller_image_public_id && prev.seller_image_public_id !== sellerImage.public_id) {
          await deleteReplacedSellerImage("listing", listingId!, prev.seller_image_public_id);
        }
      }
      const { error: vErr } = await supabase.from("product_variations").insert(
        variations.map(v => ({
          listing_id: listingId!, unit: v.unit, quantity: v.quantity, price: v.price,
          option_title: v.option_title?.trim() || null,
          option_description: v.option_description?.trim() || null,
          option_image: v.option_image?.trim() || null,
          option_image_public_id: v.option_image?.trim() ? (v.option_image_public_id || null) : null,
        }))
      );
      if (vErr) throw vErr;
      await saveRecommendations(target.id);
      toast.success(`${target.name} added to your shop`);
      setTarget(null);
      await load();
      onChanged?.();
    } catch (e: any) {
      toast.error(e?.message || "Could not add this product");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveRecsOnly = async () => {
    if (!recTarget) return;
    setSaving(true);
    try {
      await saveRecommendations(recTarget.id);
      toast.success("Recommendations saved");
      setRecTarget(null);
      await load();
    } catch (e: any) {
      toast.error(e?.message || "Could not save recommendations");
    } finally {
      setSaving(false);
    }
  };

  const recPickerProducts = (excludeId: string) => {
    const s = recSearch.trim().toLowerCase();
    return products
      .filter(p => p.id !== excludeId)
      .filter(p => !s || p.name?.toLowerCase().includes(s))
      .slice(0, 60);
  };

  const RecPicker = ({ excludeId }: { excludeId: string }) => (
    <div className="rounded-lg border bg-muted/20 p-3">
      <div className="mb-2 flex items-center gap-2">
        <Sparkles className="h-4 w-4 text-primary" />
        <Label className="text-sm">Often bought together / similar products</Label>
      </div>
      <p className="mb-2 text-[11px] text-muted-foreground">
        Buyers will see these on the product page as suggestions.
      </p>
      <Input value={recSearch} onChange={e => setRecSearch(e.target.value)} placeholder="Search products…" className="mb-2 h-8 text-xs" />
      <div className="max-h-48 space-y-1 overflow-y-auto pr-1">
        {recPickerProducts(excludeId).map(p => (
          <label key={p.id} className="flex cursor-pointer items-center gap-2 rounded px-1 py-1 text-sm hover:bg-muted/50">
            <Checkbox
              checked={selectedRecs.includes(p.id)}
              onCheckedChange={(c) => setSelectedRecs(prev => c ? [...prev, p.id] : prev.filter(x => x !== p.id))}
            />
            <span className="truncate text-foreground">{p.name}</span>
          </label>
        ))}
      </div>
      {selectedRecs.length > 0 && (
        <p className="mt-2 text-[11px] text-muted-foreground">{selectedRecs.length} selected</p>
      )}
    </div>
  );

  if (loading) {
    return <div className="flex justify-center py-12"><div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" /></div>;
  }

  return (
    <div>
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
        <div className="relative w-full sm:max-w-sm">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} placeholder="Search all products…" className="h-11 rounded-full bg-card pl-10 sm:h-10" />
        </div>
        <p className="text-xs text-muted-foreground">{filtered.length} products in the catalog</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
        {pageItems.map(p => {
          const mine = listingsByProduct[p.id] || [];
          const recCount = recs.filter(r => r.product_id === p.id).length;
          return (
            <div key={p.id} className="flex gap-3 rounded-2xl border border-border/70 bg-card p-3.5 shadow-soft sm:p-4">
              <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-muted">
                {p.image_url
                  ? <img src={p.image_url} alt={p.name} className="h-full w-full object-cover" loading="lazy" />
                  : <div className="flex h-full w-full items-center justify-center text-muted-foreground"><Store className="h-5 w-5" /></div>}
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="line-clamp-2 text-sm font-bold leading-snug text-foreground sm:truncate sm:text-base">{p.name}</h3>
                <p className="text-xs text-muted-foreground">{(p as any).categories?.name || "Uncategorized"}</p>
                <div className="mt-1 flex flex-wrap gap-1">
                  {mine.length > 0 && <Badge variant="secondary" className="text-[10px]">In my shop ({mine.length})</Badge>}
                  {recCount > 0 && <Badge variant="outline" className="text-[10px]">{recCount} suggestions</Badge>}
                </div>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  <Button size="sm" className="h-9 rounded-xl px-3 text-xs sm:text-sm" onClick={() => openAdd(p)}>
                    <Plus className="mr-1 h-3.5 w-3.5" aria-hidden="true" /> Add to my shop
                  </Button>
                  <Button size="sm" variant="outline" className="h-9 rounded-xl px-3 text-xs sm:text-sm" onClick={() => openRecs(p)}>
                    <Sparkles className="mr-1 h-3.5 w-3.5" aria-hidden="true" /> Suggestions
                  </Button>
                </div>
              </div>
            </div>
          );
        })}
        {pageItems.length === 0 && (
          <p className="col-span-full py-8 text-center text-muted-foreground">No products found</p>
        )}
      </div>

      {totalPages > 1 && (
        <div className="mt-4 flex items-center justify-between">
          <span className="text-sm text-muted-foreground">Page {page} of {totalPages}</span>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(p => p - 1)}><ChevronLeft className="h-4 w-4" /></Button>
            <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}><ChevronRight className="h-4 w-4" /></Button>
          </div>
        </div>
      )}

      {/* Add to shop */}
      <Dialog open={!!target} onOpenChange={o => !o && setTarget(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Add {target?.name} to my shop</DialogTitle>
            <DialogDescription>Set your market and your price options for this product.</DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div>
              <Label>Market</Label>
              <Select value={marketId} onValueChange={setMarketId}>
                <SelectTrigger className="mt-1"><SelectValue placeholder="Choose a market" /></SelectTrigger>
                <SelectContent>
                  {markets.map(m => {
                    const already = (listingsByProduct[target?.id] || []).some(l => l.market_id === m.id);
                    return <SelectItem key={m.id} value={m.id}>{m.name}{already ? " (already listed — options will be added)" : ""}</SelectItem>;
                  })}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label>My product photo</Label>
              <div className="mt-1"><SellerImageUpload value={sellerImage} fallbackUrl={target?.image_url} onChange={setSellerImage} /></div>
            </div>

            <div className="space-y-3">
              <Label>Price options</Label>
              {variations.map((v, vi) => (
                <div key={vi} className="space-y-2 rounded-md border bg-background/60 p-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Select value={v.unit} onValueChange={val => updateVariation(vi, "unit", val)}>
                      <SelectTrigger className="w-[100px]"><SelectValue /></SelectTrigger>
                      <SelectContent>{UNITS.map(u => <SelectItem key={u} value={u}>{u}</SelectItem>)}</SelectContent>
                    </Select>
                    <Input type="number" step="any" placeholder="Qty" className="w-[80px]" value={v.quantity}
                      onChange={e => updateVariation(vi, "quantity", parseFloat(e.target.value) || 0)} />
                    <Input type="number" placeholder="Price (RWF)" className="w-[130px]" value={v.price || ""}
                      onChange={e => updateVariation(vi, "price", parseInt(e.target.value) || 0)} />
                    {variations.length > 1 && (
                      <Button size="sm" variant="ghost" className="text-destructive"
                        onClick={() => setVariations(vs => vs.filter((_, i) => i !== vi))}><X className="h-3 w-3" /></Button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <Input placeholder="Option title (optional, short)" maxLength={60} className="h-8 text-xs"
                      value={v.option_title || ""} onChange={e => updateVariation(vi, "option_title", e.target.value)} />
                    <Input placeholder="Short description (optional, few words)" maxLength={140} className="h-8 text-xs sm:col-span-2"
                      value={v.option_description || ""} onChange={e => updateVariation(vi, "option_description", e.target.value)} />
                  </div>
                  <SellerImageUpload compact
                    value={v.option_image ? { url: v.option_image, public_id: v.option_image_public_id || null } : null}
                    fallbackUrl={sellerImage?.url || target?.image_url}
                    hint="Option photo (optional) — upload or paste a link."
                    onChange={img => setVariations(vs => vs.map((x, idx) => idx === vi ? { ...x, option_image: img?.url || "", option_image_public_id: img?.public_id || null } : x))} />
                </div>
              ))}
              <Button size="sm" variant="ghost" className="text-xs"
                onClick={() => setVariations(vs => [...vs, { unit: "kg", quantity: 1, price: 0 }])}>
                <Plus className="mr-1 h-3 w-3" /> Add price option
              </Button>
              <p className="text-[11px] text-muted-foreground">This is your earning price — commission is added separately.</p>
            </div>

            {target && <RecPicker excludeId={target.id} />}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setTarget(null)}>Cancel</Button>
            <Button onClick={handleSave} disabled={saving}><Save className="mr-2 h-4 w-4" /> Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Recommendations only */}
      <Dialog open={!!recTarget} onOpenChange={o => !o && setRecTarget(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Suggestions for {recTarget?.name}</DialogTitle>
            <DialogDescription>Pick products that go well with this one.</DialogDescription>
          </DialogHeader>
          {recTarget && <RecPicker excludeId={recTarget.id} />}
          <DialogFooter>
            <Button variant="outline" onClick={() => setRecTarget(null)}>Cancel</Button>
            <Button onClick={handleSaveRecsOnly} disabled={saving}><Save className="mr-2 h-4 w-4" /> Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default SellerCatalog;
