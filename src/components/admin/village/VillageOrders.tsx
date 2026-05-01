import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { ChevronDown, Ban } from "lucide-react";
import { toast } from "sonner";

const STATUSES = ["pending", "confirmed", "delivered", "cancelled"];

const VillageOrders = () => {
  const [orders, setOrders] = useState<any[]>([]);

  const load = async () => {
    const { data } = await supabase
      .from("village_orders")
      .select(`*, village_vendors(name, business_name, phone),
               village_business_areas(name), village_sectors(name), village_districts(name),
               village_order_items(*)`)
      .order("created_at", { ascending: false });
    setOrders(data || []);
  };
  useEffect(() => { load(); }, []);

  const setStatus = async (id: string, status: string) => {
    const { error } = await supabase.from("village_orders").update({ status }).eq("id", id);
    if (error) toast.error(error.message); else { toast.success("Status updated"); load(); }
  };

  const markUnavailable = async (item: any) => {
    const refundStr = prompt(`Refund amount for "${item.product_name}" (max ${item.total}):`, String(item.total));
    if (!refundStr) return;
    const refund = Number(refundStr);
    const comment = prompt("Comment (e.g. out of stock):") || "";
    const { error } = await supabase.rpc("village_mark_item_unavailable", {
      _item_id: item.id, _refund: refund, _comment: comment,
    });
    if (error) toast.error(error.message); else { toast.success("Marked unavailable, refund recorded"); load(); }
  };

  return (
    <div className="space-y-3">
      {orders.map((o) => (
        <Collapsible key={o.id}>
          <Card className="p-4">
            <div className="flex justify-between items-start gap-3 flex-wrap">
              <div className="min-w-0">
                <div className="font-semibold">{o.buyer_name} • {o.buyer_phone}</div>
                <div className="text-sm text-muted-foreground">
                  Vendor: {o.village_vendors?.business_name || o.village_vendors?.name} ({o.village_vendors?.phone})
                </div>
                <div className="text-sm text-muted-foreground">
                  {o.village_districts?.name} / {o.village_sectors?.name} / {o.village_business_areas?.name}
                </div>
                <div className="text-xs text-muted-foreground">{new Date(o.created_at).toLocaleString()}</div>
              </div>
              <div className="text-right">
                <div className="font-semibold">{o.total_paid} RWF</div>
                {o.refund_amount > 0 && <div className="text-sm text-destructive">Refund: {o.refund_amount}</div>}
                <Badge>{o.status}</Badge>
              </div>
            </div>

            <div className="flex gap-2 mt-3 flex-wrap">
              <Select value={o.status} onValueChange={(v) => setStatus(o.id, v)}>
                <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                <SelectContent>{STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
              </Select>
              <CollapsibleTrigger asChild>
                <Button variant="outline" size="sm">View More <ChevronDown className="h-4 w-4 ml-1" /></Button>
              </CollapsibleTrigger>
            </div>

            <CollapsibleContent className="mt-4">
              <pre className="bg-muted p-3 rounded text-xs whitespace-pre-wrap">
{`Order of ${o.buyer_name} / ${o.buyer_phone}
-----------------details----------------
${o.village_order_items?.map((it: any, i: number) => `${i + 1}. ${it.product_name}: ${it.quantity}/${it.unit}/${it.unit_price} = ${it.total}${it.unavailable ? ` [UNAVAILABLE - refund ${it.refund_amount}${it.comment ? `: ${it.comment}` : ""}]` : ""}`).join("\n")}
----------------------
Subtotal: ${o.subtotal}
Transport: ${o.transport}
Commission: ${o.commission}
----------------------
Total Paid: ${o.total_paid}
${o.refund_amount > 0 ? `----------------------\nRefunded: ${o.refund_amount}` : ""}
----------------------
Payment name: ${o.buyer_name} / ${o.buyer_phone}
Seller: ${o.village_vendors?.business_name || o.village_vendors?.name} / ${o.village_vendors?.phone}`}
              </pre>
              <div className="mt-3 space-y-1">
                <p className="text-sm font-medium">Mark items unavailable:</p>
                {o.village_order_items?.filter((it: any) => !it.unavailable).map((it: any) => (
                  <div key={it.id} className="flex justify-between items-center text-sm border rounded p-2">
                    <span>{it.product_name} ({it.total} RWF)</span>
                    <Button size="sm" variant="outline" onClick={() => markUnavailable(it)}>
                      <Ban className="h-3 w-3 mr-1" /> Unavailable
                    </Button>
                  </div>
                ))}
              </div>
            </CollapsibleContent>
          </Card>
        </Collapsible>
      ))}
      {orders.length === 0 && <p className="text-center text-muted-foreground py-8">No orders yet.</p>}
    </div>
  );
};

export default VillageOrders;
