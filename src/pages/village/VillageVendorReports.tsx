import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Download } from "lucide-react";
import { VillageVendorGuard } from "@/hooks/useCurrentVillageVendor";

const ranges = { today: 1, "7d": 7, "30d": 30 } as const;
type RangeKey = keyof typeof ranges;

const VillageVendorReports = () => (
  <VillageVendorGuard title="Reports">{(v) => <Inner vendorId={v.id} />}</VillageVendorGuard>
);

const Inner = ({ vendorId }: { vendorId: string }) => {
  const [range, setRange] = useState<RangeKey>("today");
  const [orders, setOrders] = useState<any[]>([]);

  useEffect(() => {
    const since = new Date();
    if (range === "today") since.setHours(0, 0, 0, 0);
    else since.setDate(since.getDate() - ranges[range]);
    supabase.from("village_orders").select("*, village_order_items(*)")
      .eq("vendor_id", vendorId).gte("created_at", since.toISOString())
      .order("created_at", { ascending: false })
      .then(({ data }) => setOrders(data || []));
  }, [vendorId, range]);

  const stats = useMemo(() => {
    const valid = orders.filter((o) => o.status !== "cancelled");
    const sales = valid.reduce((s, o) => s + (o.subtotal || 0), 0);
    const refunds = valid.reduce((s, o) => s + (o.refund_amount || 0), 0);
    const commission = valid.reduce((s, o) => s + (o.commission || 0), 0);
    const transport = valid.reduce((s, o) => s + (o.transport || 0), 0);
    // Net = sales − refunds − (commission only when vendor pays)
    const net = valid.reduce((s, o) => {
      const c = o.commission_payer === "vendor" ? (o.commission || 0) : 0;
      return s + (o.subtotal || 0) - (o.refund_amount || 0) - c;
    }, 0);
    return { count: orders.length, sales, refunds, commission, transport, net };
  }, [orders]);

  const exportCsv = () => {
    const rows = [
      ["Tracking", "Date", "Buyer", "Phone", "Status", "Subtotal", "Transport", "Commission", "CommissionPayer", "Refund", "TotalPaid"],
      ...orders.map((o) => [
        o.tracking_code, new Date(o.created_at).toISOString(), o.buyer_name, o.buyer_phone,
        o.status, o.subtotal, o.transport, o.commission, o.commission_payer, o.refund_amount, o.total_paid,
      ]),
    ];
    const csv = rows.map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vendor-report-${range}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <Tabs value={range} onValueChange={(v: any) => setRange(v)}>
        <TabsList>
          <TabsTrigger value="today">Today</TabsTrigger>
          <TabsTrigger value="7d">Last 7 days</TabsTrigger>
          <TabsTrigger value="30d">Last 30 days</TabsTrigger>
        </TabsList>
      </Tabs>

      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        <Stat label="Orders" value={stats.count} />
        <Stat label="Sales (gross)" value={`${stats.sales.toLocaleString()} RWF`} />
        <Stat label="Refunds" value={`${stats.refunds.toLocaleString()} RWF`} />
        <Stat label="Commission" value={`${stats.commission.toLocaleString()} RWF`} />
        <Stat label="Transport" value={`${stats.transport.toLocaleString()} RWF`} />
        <Stat label="Net earnings" value={`${stats.net.toLocaleString()} RWF`} highlight />
      </div>

      <Button onClick={exportCsv} variant="outline"><Download className="h-4 w-4 mr-2" /> Export CSV</Button>

      <Card className="p-4">
        <h3 className="font-semibold mb-2">Orders in this period</h3>
        {orders.length === 0 && <p className="text-sm text-muted-foreground">No orders.</p>}
        <div className="space-y-1 text-sm">
          {orders.map((o) => (
            <div key={o.id} className="flex justify-between border-b py-1">
              <span>#{o.tracking_code} · {o.buyer_name} · {o.status}</span>
              <span>{o.total_paid} RWF</span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
};

const Stat = ({ label, value, highlight }: { label: string; value: any; highlight?: boolean }) => (
  <Card className={`p-4 ${highlight ? "border-primary" : ""}`}>
    <p className="text-xs text-muted-foreground">{label}</p>
    <p className={`text-lg font-bold ${highlight ? "text-primary" : ""}`}>{value}</p>
  </Card>
);

export default VillageVendorReports;
