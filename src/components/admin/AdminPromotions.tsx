import { useEffect, useState, useCallback } from "react";
import { toast } from "sonner";
import { RefreshCw, EyeOff, Eye, Trash2, Plus, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";

interface Row {
  id: string;
  product_id: string;
  reason: string;
  auto_generated: boolean;
  hidden: boolean;
  score: number;
  created_at: string;
  product?: { id: string; name: string; image_url: string | null } | null;
}

const REASONS = ["discount", "promotional", "recommended", "trending_today", "trending_yesterday"];

export default function AdminPromotions() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [addingProductId, setAddingProductId] = useState("");
  const [addingReason, setAddingReason] = useState("recommended");
  const [productSearch, setProductSearch] = useState("");
  const [productMatches, setProductMatches] = useState<{ id: string; name: string }[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from("product_promotions")
      .select("*, product:products(id, name, image_url)")
      .order("hidden", { ascending: true })
      .order("score", { ascending: false });
    setRows(((data as any) || []) as Row[]);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    const q = productSearch.trim();
    if (q.length < 2) { setProductMatches([]); return; }
    const t = setTimeout(async () => {
      const { data } = await supabase.from("products").select("id, name").ilike("name", `%${q}%`).limit(8);
      setProductMatches((data as any) || []);
    }, 250);
    return () => clearTimeout(t);
  }, [productSearch]);

  const refresh = async () => {
    setRefreshing(true);
    const { error } = await supabase.rpc("refresh_product_promotions");
    if (error) toast.error(error.message); else toast.success("Promotions refreshed");
    await load();
    setRefreshing(false);
  };

  const toggleHidden = async (r: Row) => {
    await supabase.from("product_promotions").update({ hidden: !r.hidden }).eq("id", r.id);
    await load();
  };

  const remove = async (r: Row) => {
    if (!confirm("Remove this promotion?")) return;
    await supabase.from("product_promotions").delete().eq("id", r.id);
    await load();
  };

  const add = async () => {
    if (!addingProductId) { toast.error("Pick a product"); return; }
    const { error } = await supabase.from("product_promotions").insert({
      product_id: addingProductId,
      reason: addingReason,
      auto_generated: false,
      score: 50,
    });
    if (error) toast.error(error.message);
    else {
      toast.success("Promotion added");
      setAddingProductId("");
      setProductSearch("");
      await load();
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold flex items-center gap-2"><Sparkles className="h-5 w-5 text-primary" />Product Promotions</h2>
          <p className="text-xs text-muted-foreground">Auto-generated from discounts and trending sales. You can add, hide or delete rows.</p>
        </div>
        <Button onClick={refresh} disabled={refreshing} variant="outline" size="sm">
          <RefreshCw className={`h-4 w-4 mr-2 ${refreshing ? "animate-spin" : ""}`} />
          Refresh auto promotions
        </Button>
      </div>

      <div className="rounded-xl border p-4 space-y-3 bg-muted/30">
        <p className="text-sm font-semibold">Add manual promotion</p>
        <div className="grid gap-2 sm:grid-cols-[1fr_180px_120px]">
          <div className="relative">
            <Input placeholder="Search product…" value={productSearch} onChange={(e) => setProductSearch(e.target.value)} />
            {productMatches.length > 0 && (
              <div className="absolute z-10 mt-1 w-full rounded-lg border bg-popover shadow-lg max-h-52 overflow-y-auto">
                {productMatches.map((p) => (
                  <button
                    key={p.id}
                    className={`block w-full text-left px-3 py-2 text-sm hover:bg-muted ${addingProductId === p.id ? "bg-primary/10 text-primary" : ""}`}
                    onClick={() => { setAddingProductId(p.id); setProductSearch(p.name); setProductMatches([]); }}
                  >
                    {p.name}
                  </button>
                ))}
              </div>
            )}
          </div>
          <Select value={addingReason} onValueChange={setAddingReason}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {REASONS.map((r) => <SelectItem key={r} value={r}>{r.replace("_", " ")}</SelectItem>)}
            </SelectContent>
          </Select>
          <Button onClick={add}><Plus className="h-4 w-4 mr-1" />Add</Button>
        </div>
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">No promotions yet. Click <em>Refresh</em> to auto-generate from discounts and trending sales.</p>
      ) : (
        <div className="grid gap-2">
          {rows.map((r) => (
            <div key={r.id} className={`flex items-center gap-3 rounded-xl border p-3 ${r.hidden ? "opacity-60" : ""}`}>
              <div className="h-12 w-12 shrink-0 rounded-lg bg-muted overflow-hidden">
                {r.product?.image_url ? <img src={r.product.image_url} alt="" className="h-full w-full object-cover" /> : null}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold truncate">{r.product?.name || "(deleted product)"}</p>
                <p className="text-xs text-muted-foreground">
                  {r.reason.replace("_", " ")} · score {r.score} · {r.auto_generated ? "auto" : "manual"}
                </p>
              </div>
              <Button size="sm" variant="outline" onClick={() => toggleHidden(r)}>
                {r.hidden ? <><Eye className="h-3.5 w-3.5 mr-1" />Show</> : <><EyeOff className="h-3.5 w-3.5 mr-1" />Hide</>}
              </Button>
              <Button size="sm" variant="ghost" className="text-destructive" onClick={() => remove(r)}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
