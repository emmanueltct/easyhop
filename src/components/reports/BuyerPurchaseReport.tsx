import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Download, Loader2, FileSpreadsheet, Search, ChevronLeft, ChevronRight } from "lucide-react";
import { formatPrice, formatDateTime } from "@/lib/formatters";
import { createRefundLookup } from "@/lib/refund-utils";
import * as XLSX from "xlsx";
import { toast } from "sonner";

type Row = {
  order_id: string;
  date: string;
  market_id: string | null;
  market_name: string;
  driver_name: string;
  product_name: string;
  quantity: number;
  unit: string;
  unit_quantity: number;
  unit_price: number;
  amount_paid: number;
  status: "picked" | "refunded" | "pending" | "cancelled";
  refund_amount: number;
};

const PAGE_SIZE = 15;

const BuyerPurchaseReport = () => {
  const { user } = useAuth();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [marketFilter, setMarketFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [driverFilter, setDriverFilter] = useState<string>("all");
  const [from, setFrom] = useState<string>("");
  const [to, setTo] = useState<string>("");
  const [search, setSearch] = useState<string>("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    if (!user) return;
    (async () => {
      setLoading(true);
      const { data: orders } = await supabase
        .from("orders")
        .select("id, created_at, market_id, status, driver_id, cart_snapshot")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });

      const orderIds = (orders || []).map((o: any) => o.id);
      const marketIds = [...new Set((orders || []).map((o: any) => o.market_id).filter(Boolean))];
      const driverIds = [...new Set((orders || []).map((o: any) => o.driver_id).filter(Boolean))];

      const [marketsRes, driversRes, itemStatusesRes, refundsRes] = await Promise.all([
        marketIds.length
          ? supabase.from("markets").select("id, name").in("id", marketIds as any)
          : Promise.resolve({ data: [] as any[] }),
        driverIds.length
          ? supabase.from("drivers").select("id, user_id, name").in("id", driverIds as any)
          : Promise.resolve({ data: [] as any[] }),
        orderIds.length
          ? supabase.from("order_item_statuses").select("*").in("order_id", orderIds)
          : Promise.resolve({ data: [] as any[] }),
        orderIds.length
          ? supabase.from("refunds").select("id, order_id, status, total_refund_amount").in("order_id", orderIds)
          : Promise.resolve({ data: [] as any[] }),
      ]);

      const driverUserIds = (driversRes.data || []).map((d: any) => d.user_id).filter(Boolean);
      const { data: driverProfiles } = driverUserIds.length
        ? await supabase.from("profiles").select("user_id, full_name").in("user_id", driverUserIds)
        : { data: [] as any[] };

      const refundIds = (refundsRes.data || []).map((r: any) => r.id);
      const { data: refundItems } = refundIds.length
        ? await supabase.from("refund_items").select("*").in("refund_id", refundIds)
        : { data: [] as any[] };

      const marketMap: Record<string, string> = {};
      (marketsRes.data || []).forEach((m: any) => (marketMap[m.id] = m.name));

      const driverMap: Record<string, string> = {};
      (driversRes.data || []).forEach((d: any) => {
        const profile = (driverProfiles || []).find((p: any) => p.user_id === d.user_id);
        driverMap[d.id] = profile?.full_name || d.name || "Driver";
      });

      const itemStatuses = itemStatusesRes.data || [];

      const out: Row[] = [];
      for (const o of orders || []) {
        const cart = Array.isArray(o.cart_snapshot) ? o.cart_snapshot : [];
        const orderStatuses = itemStatuses.filter((s: any) => s.order_id === o.id);
        const orderRefunds = (refundsRes.data || [])
          .filter((r: any) => r.order_id === o.id)
          .map((r: any) => ({
            ...r,
            refund_items: (refundItems || []).filter((ri: any) => ri.refund_id === r.id),
          }));
        const lookup = createRefundLookup(orderRefunds, orderStatuses);

        // Fallback map: product_name -> not_available status row (handles
        // mismatched seller_id between cart_snapshot and order_item_statuses)
        const naByName = new Map<string, any>();
        orderStatuses
          .filter((s: any) => s.status === "not_available")
          .forEach((s: any) => {
            const key = (s.product_name || "").toLowerCase();
            if (key && !naByName.has(key)) naByName.set(key, s);
          });

        for (const rawItem of cart) {
          const item: any = rawItem;
          const qty = Number(item?.quantity || 0);
          const unit = Number(item?.unit_price || item?.price || 0);
          let refundAmt = lookup.getRefundAmount(item);
          let isRefunded = lookup.isRefunded(item);

          // Fallback: match not_available item by product name within this order
          if (!isRefunded) {
            const itemName = (item?.product_name || item?.name || "").toLowerCase();
            const naMatch = itemName ? naByName.get(itemName) : null;
            if (naMatch) {
              refundAmt = Number(naMatch.refund_amount || qty * unit);
              isRefunded = true;
            }
          }

          let status: Row["status"] = "pending";
          if (o.status === "cancelled") status = "cancelled";
          else if (isRefunded) status = "refunded";
          else if (o.status === "buyer_confirmed" || o.status === "delivered") status = "picked";

          out.push({
            order_id: o.id,
            date: o.created_at,
            market_id: o.market_id,
            market_name: marketMap[o.market_id] || "—",
            driver_name: o.driver_id ? driverMap[o.driver_id] || "—" : "—",
            product_name: item?.name || item?.product_name || "Product",
            quantity: qty,
            unit: item?.unit || "",
            unit_quantity: Number(item?.unit_quantity || 1),
            unit_price: unit,
            amount_paid: status === "refunded" ? Math.max(0, qty * unit - refundAmt) : qty * unit,
            status,
            refund_amount: refundAmt,
          });
        }
      }
      setRows(out);
      setLoading(false);
    })();
  }, [user]);

  const markets = useMemo(() => {
    const m = new Map<string, string>();
    rows.forEach((r) => r.market_id && m.set(r.market_id, r.market_name));
    return [...m.entries()];
  }, [rows]);

  const drivers = useMemo(() => {
    const s = new Set<string>();
    rows.forEach((r) => r.driver_name && r.driver_name !== "—" && s.add(r.driver_name));
    return [...s];
  }, [rows]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (marketFilter !== "all" && r.market_id !== marketFilter) return false;
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (driverFilter !== "all" && r.driver_name !== driverFilter) return false;
      if (from && new Date(r.date) < new Date(from)) return false;
      if (to && new Date(r.date) > new Date(to + "T23:59:59")) return false;
      if (q) {
        const hay = `${r.product_name} ${r.market_name} ${r.driver_name} ${r.order_id.slice(0, 8)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rows, marketFilter, statusFilter, driverFilter, from, to, search]);

  // Reset to page 1 when filters change
  useEffect(() => {
    setPage(1);
  }, [marketFilter, statusFilter, driverFilter, from, to, search]);

  const totals = useMemo(() => {
    const totalPaid = filtered.reduce((s, r) => s + r.amount_paid, 0);
    const totalRefunded = filtered.reduce((s, r) => s + r.refund_amount, 0);
    const totalQty = filtered.reduce((s, r) => s + r.quantity, 0);
    return { totalPaid, totalRefunded, totalQty, count: filtered.length };
  }, [filtered]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pageRows = useMemo(
    () => filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [filtered, page]
  );

  const exportExcel = () => {
    if (!filtered.length) return toast.error("No data to export");
    const data: any[] = filtered.map((r) => ({
      Date: formatDateTime(r.date),
      "Order ID": r.order_id.slice(0, 8),
      Market: r.market_name,
      Driver: r.driver_name,
      Product: r.product_name,
      Quantity: r.quantity,
      Unit: r.unit ? `${r.unit_quantity} ${r.unit}` : "",
      "Unit Price (RWF)": r.unit_price,
      "Amount Paid (RWF)": r.amount_paid,
      Status: r.status,
      "Refunded (RWF)": r.refund_amount,
    }));
    data.push({
      Date: "",
      "Order ID": "",
      Market: "",
      Driver: "",
      Product: "TOTAL",
      Quantity: totals.totalQty,
      Unit: "",
      "Unit Price (RWF)": "",
      "Amount Paid (RWF)": totals.totalPaid,
      Status: "",
      "Refunded (RWF)": totals.totalRefunded,
    });
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Purchases");
    const fname = `my-purchases-${new Date().toISOString().slice(0, 10)}.xlsx`;
    XLSX.writeFile(wb, fname);
    toast.success("Report downloaded");
  };

  const statusBadge = (s: Row["status"]) => {
    const map: Record<Row["status"], string> = {
      picked: "bg-primary/15 text-primary",
      refunded: "bg-destructive/15 text-destructive",
      pending: "bg-amber-100 text-amber-800",
      cancelled: "bg-muted text-muted-foreground",
    };
    return (
      <Badge className={`${map[s]} capitalize`} variant="outline">
        {s}
      </Badge>
    );
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between flex-wrap gap-3">
        <CardTitle className="flex items-center gap-2">
          <FileSpreadsheet className="h-5 w-5 text-primary" />
          My purchases report
        </CardTitle>
        <Button onClick={exportExcel} disabled={loading || filtered.length === 0} className="gap-2">
          <Download className="h-4 w-4" /> Download Excel
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by product, market, driver, or order ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>

        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <div>
            <Label className="text-xs">Market</Label>
            <Select value={marketFilter} onValueChange={setMarketFilter}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All markets</SelectItem>
                {markets.map(([id, name]) => (
                  <SelectItem key={id} value={id}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">Status</Label>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All</SelectItem>
                <SelectItem value="picked">Picked</SelectItem>
                <SelectItem value="refunded">Refunded</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="cancelled">Cancelled</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">Driver</Label>
            <Select value={driverFilter} onValueChange={setDriverFilter}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All drivers</SelectItem>
                {drivers.map((d) => (
                  <SelectItem key={d} value={d}>
                    {d}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs">From</Label>
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div>
            <Label className="text-xs">To</Label>
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="rounded-lg border p-3">
            <div className="text-xs text-muted-foreground">Items</div>
            <div className="text-lg font-bold">{totals.count}</div>
          </div>
          <div className="rounded-lg border p-3">
            <div className="text-xs text-muted-foreground">Total quantity</div>
            <div className="text-lg font-bold">{totals.totalQty}</div>
          </div>
          <div className="rounded-lg border p-3">
            <div className="text-xs text-muted-foreground">Total paid</div>
            <div className="text-lg font-bold">{formatPrice(totals.totalPaid)}</div>
          </div>
          <div className="rounded-lg border p-3">
            <div className="text-xs text-muted-foreground">Total refunded</div>
            <div className="text-lg font-bold text-destructive">{formatPrice(totals.totalRefunded)}</div>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-10 text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin mr-2" /> Loading…
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center text-muted-foreground py-10">No purchases match your filters.</div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-xs uppercase text-muted-foreground border-b">
                  <tr>
                    <th className="py-2 pr-4">Date</th>
                    <th className="py-2 pr-4">Order</th>
                    <th className="py-2 pr-4">Market</th>
                    <th className="py-2 pr-4">Driver</th>
                    <th className="py-2 pr-4">Product</th>
                    <th className="py-2 pr-4 text-right">Qty</th>
                    <th className="py-2 pr-4">Unit</th>
                    <th className="py-2 pr-4 text-right">Unit price</th>
                    <th className="py-2 pr-4 text-right">Paid</th>
                    <th className="py-2 pr-4 text-right">Refunded</th>
                    <th className="py-2 pr-4">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map((r, i) => (
                    <tr key={i} className="border-b last:border-0">
                      <td className="py-2 pr-4 whitespace-nowrap">{formatDateTime(r.date)}</td>
                      <td className="py-2 pr-4 font-mono text-xs">#{r.order_id.slice(0, 8)}</td>
                      <td className="py-2 pr-4">{r.market_name}</td>
                      <td className="py-2 pr-4">{r.driver_name}</td>
                      <td className={`py-2 pr-4 ${r.status === "refunded" ? "line-through text-muted-foreground" : ""}`}>
                        {r.product_name}
                      </td>
                      <td className="py-2 pr-4 text-right font-mono">{r.quantity}</td>
                      <td className="py-2 pr-4 text-xs text-muted-foreground">
                        {r.unit ? `${r.unit_quantity} ${r.unit}` : "—"}
                      </td>
                      <td className="py-2 pr-4 text-right font-mono">{formatPrice(r.unit_price)}</td>
                      <td className="py-2 pr-4 text-right font-mono font-semibold">{formatPrice(r.amount_paid)}</td>
                      <td className="py-2 pr-4 text-right font-mono text-destructive">
                        {r.refund_amount > 0 ? formatPrice(r.refund_amount) : "—"}
                      </td>
                      <td className="py-2 pr-4">{statusBadge(r.status)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-between pt-2">
                <span className="text-sm text-muted-foreground">
                  Page {page} of {totalPages} · {filtered.length} items
                </span>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
};

export default BuyerPurchaseReport;
