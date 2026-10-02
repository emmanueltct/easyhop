import { useEffect, useMemo, useState } from "react";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import Seo from "@/components/seo/Seo";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Headset, Search, UserCheck, FileText, Eye } from "lucide-react";
import { formatDateTime } from "@/lib/formatters";
import { notifyEvent, shortOrderId } from "@/lib/notify";
import DeliveryDetails from "@/components/orders/DeliveryDetails";
import CartNoteDisplay from "@/components/orders/CartNoteDisplay";
import OrderActivityTimeline from "@/components/orders/OrderActivityTimeline";

const statusLabels: Record<string, string> = {
  pending_payment: "Pending Payment",
  payment_confirmed: "Payment Confirmed",
  assigned_to_agent: "Assigned to Agent",
  shopping: "Agent Shopping",
  packed: "Packed",
  in_delivery: "In Delivery",
  delivered: "Delivered",
  buyer_confirmed: "Buyer Confirmed",
  cancelled: "Cancelled",
};

const SUPPORT_STATUSES = [
  "payment_confirmed", "assigned_to_agent", "shopping", "packed",
  "in_delivery", "delivered", "cancelled",
];

interface AgentOption {
  user_id: string;
  full_name: string;
  markets: string[];
  has_active_order: boolean;
}

export default function OrderSupportDashboard() {
  const { user } = useAuth();
  const [orders, setOrders] = useState<any[]>([]);
  const [profiles, setProfiles] = useState<Record<string, any>>({});
  const [agents, setAgents] = useState<AgentOption[]>([]);
  const [marketNames, setMarketNames] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const [detail, setDetail] = useState<any | null>(null);
  const [briefDialog, setBriefDialog] = useState<any | null>(null);
  const [briefText, setBriefText] = useState("");
  const [assignDialog, setAssignDialog] = useState<any | null>(null);
  const [selectedAgent, setSelectedAgent] = useState("");
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setLoading(true);
    const [{ data: ordersData }, { data: profileRows }, { data: roleRows }, { data: markets }] = await Promise.all([
      supabase.from("orders").select("*").order("created_at", { ascending: false }),
      supabase.from("profiles").select("user_id, full_name, email, phone"),
      supabase.from("user_roles").select("user_id, role"),
      supabase.from("markets").select("id, name"),
    ]);

    const pmap: Record<string, any> = {};
    (profileRows || []).forEach((p: any) => { pmap[p.user_id] = p; });
    setProfiles(pmap);

    const mmap: Record<string, string> = {};
    (markets || []).forEach((m: any) => { mmap[m.id] = m.name; });
    setMarketNames(mmap);

    const activeStatuses = ["assigned_to_agent", "shopping", "packed"];
    const agentIds = (roleRows || []).filter((r: any) => r.role === "agent").map((r: any) => r.user_id);
    setAgents(agentIds.map((uid: string) => ({
      user_id: uid,
      full_name: pmap[uid]?.full_name || "Agent",
      markets: [...new Set((ordersData || []).filter((o: any) => o.assigned_agent_id === uid).map((o: any) => o.market_id))] as string[],
      has_active_order: (ordersData || []).some((o: any) => o.assigned_agent_id === uid && activeStatuses.includes(o.status)),
    })));

    setOrders(ordersData || []);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const filtered = useMemo(() => orders.filter((o) => {
    if (statusFilter !== "all" && o.status !== statusFilter) return false;
    if (!search) return true;
    const s = search.toLowerCase();
    const p = profiles[o.user_id];
    return o.id.includes(s)
      || (p?.full_name || "").toLowerCase().includes(s)
      || (p?.phone || "").toLowerCase().includes(s)
      || (marketNames[o.market_id] || o.market_id || "").toLowerCase().includes(s);
  }), [orders, search, statusFilter, profiles, marketNames]);

  const saveBrief = async () => {
    if (!briefDialog) return;
    if (briefText.trim().length < 10) { toast.error("Please write a clear summary (at least 10 characters)"); return; }
    setBusy(true);
    const { error } = await supabase.from("orders").update({
      support_brief: briefText.trim(),
      support_brief_by: user!.id,
      support_brief_at: new Date().toISOString(),
    } as any).eq("id", briefDialog.id);
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Order brief saved");
    setBriefDialog(null);
    load();
  };

  const assignAgent = async () => {
    if (!assignDialog || !selectedAgent) { toast.error("Select an agent"); return; }
    if (!assignDialog.support_brief) { toast.error("Add an order description first"); return; }
    setBusy(true);
    const { error } = await supabase.from("orders").update({
      assigned_agent_id: selectedAgent,
      status: "assigned_to_agent",
    }).eq("id", assignDialog.id);
    setBusy(false);
    if (error) { toast.error(error.message); return; }

    await notifyEvent({
      event_key: "agent.assignment",
      user_ids: [selectedAgent],
      variables: { order_short: shortOrderId(assignDialog.id), total: (assignDialog.total || 0).toLocaleString() },
      dedup_key: `support-assign-${assignDialog.id}-${selectedAgent}`,
    });
    await notifyEvent({
      event_key: "order.status_changed",
      user_ids: [assignDialog.user_id],
      include_roles: ["order_support", "admin"],
      variables: { order_short: shortOrderId(assignDialog.id), status: "Assigned to Agent" },
      dedup_key: `support-assigned-${assignDialog.id}`,
    });
    toast.success("Order assigned to agent");
    setAssignDialog(null);
    setSelectedAgent("");
    load();
  };

  const updateStatus = async (order: any, status: string) => {
    const { error } = await supabase.from("orders").update({ status }).eq("id", order.id);
    if (error) { toast.error(error.message); return; }
    await notifyEvent({
      event_key: "order.status_changed",
      user_ids: [order.user_id],
      include_roles: ["order_support", "admin"],
      variables: { order_short: shortOrderId(order.id), status: statusLabels[status] || status },
      dedup_key: `support-status-${order.id}-${status}-${Date.now()}`,
    });
    toast.success(`Status updated to ${statusLabels[status] || status}`);
    load();
  };

  return (
    <div className="min-h-screen bg-background">
      <Seo title="Order Support | SokoFresh" description="Follow up on orders, brief agents and track fulfilment." noindex />
      <Header />
      <main className="container py-8">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10">
            <Headset className="h-6 w-6 text-primary" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-foreground">Order Support</h1>
            <p className="text-sm text-muted-foreground">Follow up orders, brief agents and keep buyers informed.</p>
          </div>
        </div>

        <div className="mb-4 flex flex-wrap gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search buyer, phone, market, order ID" className="pl-10" />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-[190px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              {Object.keys(statusLabels).map(s => <SelectItem key={s} value={s}>{statusLabels[s]}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        {loading ? (
          <div className="flex justify-center py-20"><div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" /></div>
        ) : (
          <div className="space-y-3">
            {filtered.map((o) => {
              const p = profiles[o.user_id];
              const agent = o.assigned_agent_id ? profiles[o.assigned_agent_id] : null;
              return (
                <div key={o.id} className="rounded-xl border bg-card p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-foreground">#{shortOrderId(o.id)} • {p?.full_name || "Buyer"}</p>
                      <p className="text-sm text-muted-foreground">{p?.phone || "—"} • {marketNames[o.market_id] || o.market_id}</p>
                      <p className="text-xs text-muted-foreground">{formatDateTime(o.created_at)}</p>
                      {agent && <p className="text-xs text-muted-foreground">Agent: {agent.full_name}</p>}
                    </div>
                    <div className="text-right">
                      <p className="font-semibold text-foreground">{(o.total || 0).toLocaleString()} RWF</p>
                      <Badge variant="outline">{statusLabels[o.status] || o.status}</Badge>
                    </div>
                  </div>

                  {o.support_brief && (
                    <div className="mt-3 rounded-lg border bg-muted/40 p-3 text-sm">
                      <p className="font-medium text-foreground">Order brief for agent</p>
                      <p className="text-muted-foreground whitespace-pre-wrap">{o.support_brief}</p>
                    </div>
                  )}

                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" onClick={() => setDetail(o)}>
                      <Eye className="h-4 w-4 mr-1" /> Details
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => { setBriefDialog(o); setBriefText(o.support_brief || ""); }}>
                      <FileText className="h-4 w-4 mr-1" /> {o.support_brief ? "Edit brief" : "Add brief"}
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => { setAssignDialog(o); setSelectedAgent(o.assigned_agent_id || ""); }}
                      disabled={!o.support_brief}
                      title={o.support_brief ? "" : "Add an order description first"}
                    >
                      <UserCheck className="h-4 w-4 mr-1" /> {o.assigned_agent_id ? "Reassign agent" : "Assign agent"}
                    </Button>
                    <Select value={o.status} onValueChange={(v) => updateStatus(o, v)}>
                      <SelectTrigger className="h-9 w-[180px]"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {SUPPORT_STATUSES.map(s => <SelectItem key={s} value={s}>{statusLabels[s]}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              );
            })}
            {filtered.length === 0 && <p className="py-16 text-center text-muted-foreground">No orders found.</p>}
          </div>
        )}
      </main>
      <Footer />

      {/* Brief dialog */}
      <Dialog open={!!briefDialog} onOpenChange={() => setBriefDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Order description for the agent</DialogTitle>
            <DialogDescription>
              Summarise what the buyer needs so the agent shops correctly (quality, sizes, substitutions, timing).
            </DialogDescription>
          </DialogHeader>
          <Textarea value={briefText} onChange={e => setBriefText(e.target.value.slice(0, 1000))} rows={6} placeholder="e.g. Buyer needs fresh tomatoes, medium size. If unavailable, call before substituting..." />
          <p className="text-xs text-muted-foreground">{briefText.length}/1000</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBriefDialog(null)}>Cancel</Button>
            <Button onClick={saveBrief} disabled={busy}>Save brief</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Assign dialog */}
      <Dialog open={!!assignDialog} onOpenChange={() => setAssignDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Assign to agent</DialogTitle>
            <DialogDescription>
              Market: {assignDialog ? (marketNames[assignDialog.market_id] || assignDialog.market_id) : ""}
            </DialogDescription>
          </DialogHeader>
          {assignDialog?.support_brief && (
            <div className="rounded-lg border bg-muted/40 p-3 text-sm text-muted-foreground whitespace-pre-wrap">
              {assignDialog.support_brief}
            </div>
          )}
          <Select value={selectedAgent} onValueChange={setSelectedAgent}>
            <SelectTrigger><SelectValue placeholder="Choose an agent" /></SelectTrigger>
            <SelectContent>
              {[...agents]
                .sort((a, b) => {
                  const am = assignDialog && a.markets.includes(assignDialog.market_id) ? 0 : 1;
                  const bm = assignDialog && b.markets.includes(assignDialog.market_id) ? 0 : 1;
                  return am - bm;
                })
                .map(a => (
                  <SelectItem key={a.user_id} value={a.user_id}>
                    {a.full_name}
                    {assignDialog && a.markets.includes(assignDialog.market_id) ? " • works this market" : ""}
                    {a.has_active_order ? " • busy" : ""}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAssignDialog(null)}>Cancel</Button>
            <Button onClick={assignAgent} disabled={busy || !selectedAgent}>Assign</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Detail dialog */}
      <Dialog open={!!detail} onOpenChange={() => setDetail(null)}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Order #{detail ? shortOrderId(detail.id) : ""}</DialogTitle>
            <DialogDescription>
              {detail ? (profiles[detail.user_id]?.full_name || "Buyer") : ""} • {detail ? (profiles[detail.user_id]?.phone || "—") : ""}
            </DialogDescription>
          </DialogHeader>
          {detail && (
            <div className="space-y-4">
              <DeliveryDetails order={detail as any} address={detail.delivery_address} description={detail.delivery_description} distanceKm={detail.delivery_distance_km} defaultExpanded />
              <div className="rounded-xl border p-3">
                <p className="font-medium text-foreground mb-2">Items</p>
                <div className="space-y-2">
                  {(Array.isArray(detail.cart_snapshot) ? detail.cart_snapshot : []).map((it: any, i: number) => (
                    <div key={i} className="text-sm border-b pb-2 last:border-0">
                      <div className="flex justify-between gap-2">
                        <span className="text-foreground">{it.product_name} × {it.quantity}</span>
                        <span className="text-muted-foreground">{((it.unit_price || 0) * (it.quantity || 0)).toLocaleString()} RWF</span>
                      </div>
                      {it.note && <CartNoteDisplay note={it.note} />}
                    </div>
                  ))}
                </div>
              </div>
              <OrderActivityTimeline orderId={detail.id} />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
