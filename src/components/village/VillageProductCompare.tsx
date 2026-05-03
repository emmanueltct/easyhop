import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Store, ArrowRight, Crown } from "lucide-react";

type Row = {
  id: string;
  vendor_id: string;
  unit: string;
  price: number;
  discount_amount: number;
  village_vendors: { id: string; name: string; business_name: string | null; phone: string };
};

interface Props {
  productId: string;
  unit?: string;
  businessAreaId: string;
  currentVendorId: string;
  onClose: () => void;
  onPick: (vendorId: string) => void;
}

const VillageProductCompare = ({ productId, unit, businessAreaId, currentVendorId, onClose, onPick }: Props) => {
  const [rows, setRows] = useState<Row[]>([]);
  const [productName, setProductName] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const { data: prod } = await supabase
        .from("village_products")
        .select("name")
        .eq("id", productId)
        .maybeSingle();
      setProductName(prod?.name || "Product");

      let query = supabase
        .from("village_vendor_products")
        .select("id,vendor_id,unit,price,discount_amount, village_vendors!inner(id,name,business_name,phone,business_area_id,blocked)")
        .eq("product_id", productId)
        .eq("available", true)
        .eq("village_vendors.business_area_id", businessAreaId)
        .eq("village_vendors.blocked", false);
      if (unit) query = query.eq("unit", unit);
      const { data } = await query;

      const sorted = ((data || []) as any[])
        .map((r) => ({ ...r, _eff: Math.max(0, r.price - (r.discount_amount || 0)) }))
        .sort((a, b) => a._eff - b._eff);
      setRows(sorted);
      setLoading(false);
    })();
  }, [productId, businessAreaId, unit]);

  const cheapest = rows[0]?.vendor_id;

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Compare prices: {productName}{unit ? ` · ${unit}` : ""}</DialogTitle>
          <DialogDescription>
            Same product{unit ? ` (${unit})` : ""} across vendors in this business area.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2 max-h-[60vh] overflow-y-auto">
          {loading && <p className="text-sm text-muted-foreground">Loading…</p>}
          {!loading && rows.length === 0 && (
            <p className="text-sm text-muted-foreground py-4 text-center">
              No other vendor lists this product in your area.
            </p>
          )}
          {rows.map((r) => {
            const eff = Math.max(0, r.price - (r.discount_amount || 0));
            const isCheapest = r.vendor_id === cheapest && rows.length > 1;
            const isCurrent = r.vendor_id === currentVendorId;
            return (
              <Card key={r.id} className={`p-3 ${isCurrent ? "border-primary" : ""}`}>
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-medium flex items-center gap-2 truncate">
                      <Store className="h-4 w-4 text-primary shrink-0" />
                      {r.village_vendors.business_name || r.village_vendors.name}
                      {isCheapest && <Crown className="h-3.5 w-3.5 text-amber-500" aria-label="Best price" />}
                      {isCurrent && <Badge variant="secondary" className="text-[10px]">Current</Badge>}
                    </div>
                    <div className="text-xs text-muted-foreground mt-0.5">
                      Unit: {r.unit}
                      {r.discount_amount > 0 && (
                        <span className="ml-2 text-destructive">−{r.discount_amount} discount</span>
                      )}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    {r.discount_amount > 0 && (
                      <div className="text-xs text-muted-foreground line-through">{r.price}</div>
                    )}
                    <div className="font-bold text-primary">{eff} RWF</div>
                  </div>
                </div>
                {!isCurrent && (
                  <Button size="sm" variant="outline" className="w-full mt-2" onClick={() => onPick(r.vendor_id)}>
                    Visit vendor <ArrowRight className="h-3 w-3 ml-1" />
                  </Button>
                )}
              </Card>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default VillageProductCompare;
