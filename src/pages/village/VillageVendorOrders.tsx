import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ChevronDown, ChevronRight, MessageCircle, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { VillageVendorGuard } from "@/hooks/useCurrentVillageVendor";

const STATUSES = ["pending", "approved", "preparing", "ready", "delivered", "rejected", "cancelled"] as const;
type Status = (typeof STATUSES)[number];

const STATUS_VARIANTS: Record<string, string> = {
  pending: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  approved: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  preparing: "bg-blue-500/15 text-blue-700 dark:text-blue-300",
  ready: "bg-violet-500/15 text-violet-700 dark:text-violet-300",
  delivered: "bg-green-500/15 text-green-700 dark:text-green-300",
  rejected: "bg-red-500/15 text-red-700 dark:text-red-300",
  cancelled: "bg-red-500/15 text-red-700 dark:text-red-300",
};

const VillageVendorOrders = () => (
  <VillageVendorGuard title="Orders">
    {(vendor) => <Inner vendorId={vendor.id} />}
  </VillageVendorGuard>
);

const Inner = ({ vendorId }: { vendorId: string }) => {
  const [orders, setOrders] = useState<any[]>([]);
  const [filter, setFilter] = useState<Status | "all">("all");
  const [expanded, setExpanded] = useState<string | null>(null);

  const load = async () => {
    const { data } = await supabase
      .from("village_orders")
      .select("*, village_order_items(*)")
      .eq("vendor_id", vendorId)
      .order("created_at", { ascending: false });
    setOrders((data as any[]) || []);
  };
  useEffect(() => { load(); }, [vendorId]);

  const filtered = filter === "all" ? orders : orders.filter((o) => o.status === filter);

  const updateStatus = async (id: string, status: Status) => {
    const { error } = await supabase.from("village_orders").update({ status }).eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Status updated");
    load();
  };

  const updateItem = async (itemId: string, payload: any) => {
    const { error } = await supabase.from("village_order_items").update(payload).eq("id", itemId);
    if (error) return toast.error(error.message);
    load();
  };

  const markItemUnavailable = async (item: any) => {
    const refundStr = window.prompt(
      `Refund amount for "${item.product_name}" (max ${item.total} RWF):`,
      String(item.total)
    );
    if (refundStr === null) return;
    const refund = Math.min(Number(refundStr) || 0, Number(item.total) || 0);
    const comment = window.prompt("Comment (e.g. out of stock):", item.comment || "") || "";
    const { error } = await supabase.from("village_order_items").update({
      unavailable: true,
      refund_amount: refund,
      comment: comment || null,
    }).eq("id", item.id);
    if (error) return toast.error(error.message);
    // Recompute order refund total
    const { data: items } = await supabase.from("village_order_items").select("refund_amount").eq("order_id", item.order_id);
    const total = (items || []).reduce((s: number, r: any) => s + (Number(r.refund_amount) || 0), 0);
    await supabase.from("village_orders").update({ refund_amount: total }).eq("id", item.order_id);
    toast.success("Marked as refunded");
    load();
  };

  const restoreItem = async (item: any) => {
    const { error } = await supabase.from("village_order_items").update({
      unavailable: false, refund_amount: 0,
    }).eq("id", item.id);
    if (error) return toast.error(error.message);
    const { data: items } = await supabase.from("village_order_items").select("refund_amount").eq("order_id", item.order_id);
    const total = (items || []).reduce((s: number, r: any) => s + (Number(r.refund_amount) || 0), 0);
    await supabase.from("village_orders").update({ refund_amount: total }).eq("id", item.order_id);
    toast.success("Item restored");
    load();
  };

  return (
    <div className="space-y-4">
      <Tabs value={filter} onValueChange={(v: any) => setFilter(v)}>
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="all">All ({orders.length})</TabsTrigger>
          {STATUSES.map((s) => (
            <TabsTrigger key={s} value={s} className="capitalize">
              {s} ({orders.filter((o) => o.status === s).length})
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {filtered.length === 0 && (
        <Card className="p-8 text-center text-muted-foreground">No orders match this filter.</Card>
      )}

      {filtered.map((o) => {
        const isOpen = expanded === o.id;
        return (
          <Card key={o.id} className="p-4">
            <button onClick={() => setExpanded(isOpen ? null : o.id)} className="w-full flex items-start justify-between text-left gap-2">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-semibold">{o.buyer_name}</span>
                  <span className="text-sm text-muted-foreground">· {o.buyer_phone}</span>
                  <Badge className={STATUS_VARIANTS[o.status] || ""}>{o.status}</Badge>
                  <span className="text-xs font-mono text-muted-foreground">#{o.tracking_code}</span>
                </div>
                <div className="text-sm text-muted-foreground">
                  {new Date(o.created_at).toLocaleString()} · {o.village_order_items?.length || 0} items · {o.total_paid} RWF
                </div>
              </div>
              {isOpen ? <ChevronDown className="h-5 w-5 mt-1" /> : <ChevronRight className="h-5 w-5 mt-1" />}
            </button>

            {isOpen && (
              <div className="mt-4 space-y-3 border-t pt-3">
                {/* Contact + delivery */}
                <div className="grid sm:grid-cols-2 gap-3 text-sm">
                  <div>
                    <p className="text-muted-foreground">Paid by</p>
                    <p>{o.payer_same ? `${o.buyer_name} (${o.buyer_phone})` : `${o.payer_name} (${o.payer_phone})`}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Deliver to</p>
                    <p>{o.receiver_same ? `${o.buyer_name} (${o.buyer_phone})` : `${o.receiver_name} (${o.receiver_phone})`}</p>
                  </div>
                  <div className="sm:col-span-2">
                    <p className="text-muted-foreground">Delivery location</p>
                    <p>{o.delivery_location || "—"}</p>
                    {o.delivery_description && <p className="text-xs text-muted-foreground mt-1">{o.delivery_description}</p>}
                  </div>
                </div>

                {/* Items */}
                <div className="space-y-2">
                  <p className="text-sm font-medium">Items</p>
                  {o.village_order_items?.map((it: any) => (
                    <div key={it.id} className={`border rounded p-2 ${it.unavailable ? "border-destructive bg-destructive/5" : ""}`}>
                      <div className="flex justify-between items-center gap-2 flex-wrap">
                        <div className={it.unavailable ? "line-through text-destructive" : ""}>
                          <span className="font-medium">{it.product_name}</span>
                          <span className="text-sm text-muted-foreground"> · {it.quantity} {it.unit} × {it.unit_price} = {it.total} RWF</span>
                        </div>
                        {it.unavailable ? (
                          <Button size="sm" variant="outline" onClick={() => restoreItem(it)}>
                            Restore
                          </Button>
                        ) : (
                          <Button size="sm" variant="outline" onClick={() => markItemUnavailable(it)}>
                            <AlertTriangle className="h-4 w-4 mr-1" /> Mark refunded
                          </Button>
                        )}
                      </div>
                      {it.unavailable && (
                        <div className="mt-1 text-xs text-destructive">
                          Refunded: {it.refund_amount || 0} RWF{it.comment ? ` — ${it.comment}` : ""}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {/* Totals — vendor sees their net (subtotal − their share of commission) */}
                {(() => {
                  const payer = o.commission_payer || "buyer";
                  const comm = Number(o.commission) || 0;
                  const sub = Number(o.subtotal) || 0;
                  const vendorShare = payer === "vendor" || payer === "embedded" ? comm
                    : payer === "shared" ? Math.max(0, comm - Math.round((comm * 50) / 100))
                    : 0;
                  const vendorNet = sub - vendorShare;
                  return (
                    <div className="text-sm space-y-1 border-t pt-2">
                      <div className="flex justify-between"><span>Subtotal</span><span>{sub} RWF</span></div>
                      {payer === "embedded" && (
                        <div className="flex justify-between text-xs text-muted-foreground"><span>Embedded commission (buyer-paid, in price)</span><span>−{comm} RWF</span></div>
                      )}
                      {(payer === "vendor" || payer === "shared") && (
                        <div className="flex justify-between text-xs text-muted-foreground"><span>Your commission share</span><span>−{vendorShare} RWF</span></div>
                      )}
                      <div className="flex justify-between font-semibold border-t pt-1"><span>Your earnings</span><span>{vendorNet} RWF</span></div>
                    </div>
                  );
                })()}

                {/* Actions */}
                <div className="flex flex-wrap gap-2 pt-2">
                  <Select value={o.status} onValueChange={(v: Status) => updateStatus(o.id, v)}>
                    <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {STATUSES.map((s) => <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <Button size="sm" variant="outline" asChild>
                    <a
                      href={`https://wa.me/${(o.buyer_phone || "").replace(/\D/g, "").replace(/^0/, "250")}?text=${encodeURIComponent(`Hi ${o.buyer_name}, regarding your order #${o.tracking_code}…`)}`}
                      target="_blank" rel="noopener noreferrer"
                    >
                      <MessageCircle className="h-4 w-4 mr-1" /> Chat with buyer
                    </a>
                  </Button>
                </div>
              </div>
            )}
          </Card>
        );
      })}
    </div>
  );
};

export default VillageVendorOrders;
