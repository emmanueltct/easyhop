import { useState, useEffect, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Search, ChevronLeft, ChevronRight, PieChart, Eye, Phone, Mail, ArrowUpDown, FileSpreadsheet, FileText, CalendarIcon, X } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { motion, AnimatePresence } from "framer-motion";
import { format } from "date-fns";
import { resolveOrderSellers, type SellerInfo } from "@/hooks/useOrderSellerResolver";
import { getAdjustedOrderFinancials } from "@/lib/order-financials";
import { exportToExcel, exportToPDF, formatDateTimeForExport, type ExportColumn } from "@/lib/report-export";
import { cn } from "@/lib/utils";
import CartNoteDisplay from "@/components/orders/CartNoteDisplay";

const PAGE_SIZE = 10;

type SortKey =
  | "created_at" | "updated_at" | "id" | "market_name" | "buyer_name" | "buyer_phone"
  | "agent_name" | "agent_phone" | "adjusted_agent_commission" | "driver_name" | "driver_phone"
  | "refund_total" | "status" | "total" | "seller_revenue" | "system_commission" | "transport_fee";

const COLUMNS: { key: SortKey; label: string; numeric?: boolean }[] = [
  { key: "created_at", label: "Date" },
  { key: "id", label: "Order" },
  { key: "market_name", label: "Market" },
  { key: "buyer_name", label: "Buyer" },
  { key: "buyer_phone", label: "Buyer Contact" },
  { key: "agent_name", label: "Agent" },
  { key: "agent_phone", label: "Agent Phone" },
  { key: "adjusted_agent_commission", label: "Agent Earning", numeric: true },
  { key: "driver_name", label: "Driver" },
  { key: "driver_phone", label: "Driver Phone" },
  { key: "total", label: "Total", numeric: true },
  { key: "transport_fee", label: "Transport", numeric: true },
  { key: "system_commission", label: "System", numeric: true },
  { key: "refund_total", label: "Refunds", numeric: true },
  { key: "status", label: "Status" },
];

export default function AdminOrderAnalysis() {
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [detailOrder, setDetailOrder] = useState<any>(null);
  const [detailItemStatuses, setDetailItemStatuses] = useState<any[]>([]);
  const [detailRefunds, setDetailRefunds] = useState<any[]>([]);
  const [sellerProfiles, setSellerProfiles] = useState<Record<string, SellerInfo>>({});
  const [listingSellerMap, setListingSellerMap] = useState<Record<string, string>>({});

  // Filters / sort
  const [columnFilters, setColumnFilters] = useState<Record<string, string>>({});
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [marketFilter, setMarketFilter] = useState<string>("all");
  const [buyerFilter, setBuyerFilter] = useState<string>("all");
  const [agentFilter, setAgentFilter] = useState<string>("all");
  const [driverFilter, setDriverFilter] = useState<string>("all");
  const [sortKey, setSortKey] = useState<SortKey>("created_at");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [dateField, setDateField] = useState<"created_at" | "updated_at">("created_at");
  const [dateFrom, setDateFrom] = useState<Date | undefined>();
  const [dateTo, setDateTo] = useState<Date | undefined>();

  useEffect(() => {
    const fetchAll = async () => {
      setLoading(true);
      const [{ data: ordersData }, { data: profiles }, { data: drivers }, { data: allRefunds }, { data: allItemStatuses }, { data: marketsData }] = await Promise.all([
        supabase.from("orders").select("*").in("status", ["in_delivery", "delivered", "buyer_confirmed", "packed", "shopping"]).order("created_at", { ascending: false }),
        supabase.from("profiles").select("user_id, full_name, phone, email"),
        supabase.from("drivers").select("id, name, phone, email"),
        supabase.from("refunds").select("*, refund_items(*)"),
        supabase.from("order_item_statuses").select("*"),
        supabase.from("markets").select("id, name"),
      ]);

      const profileMap: Record<string, any> = {};
      (profiles || []).forEach((p: any) => { profileMap[p.user_id] = p; });
      const driverMap: Record<string, any> = {};
      (drivers || []).forEach((d: any) => { driverMap[d.id] = d; });
      const marketMap: Record<string, string> = {};
      (marketsData || []).forEach((m: any) => { marketMap[m.id] = m.name; });

      const refundsByOrder: Record<string, any[]> = {};
      (allRefunds || []).forEach((r: any) => {
        if (!refundsByOrder[r.order_id]) refundsByOrder[r.order_id] = [];
        refundsByOrder[r.order_id].push(r);
      });
      const statusesByOrder: Record<string, any[]> = {};
      (allItemStatuses || []).forEach((s: any) => {
        if (!statusesByOrder[s.order_id]) statusesByOrder[s.order_id] = [];
        statusesByOrder[s.order_id].push(s);
      });

      setOrders((ordersData || []).map((o: any) => {
        const buyer = profileMap[o.user_id];
        const agent = o.assigned_agent_id ? profileMap[o.assigned_agent_id] : null;
        const driver = o.driver_id ? driverMap[o.driver_id] : null;
        const refundSources = [
          ...(refundsByOrder[o.id] || []).flatMap((r: any) => r.refund_items || []),
          ...((statusesByOrder[o.id] || []).filter((s: any) => s.status === "not_available")),
        ];
        const adjusted = getAdjustedOrderFinancials(o, refundSources);
        return {
          ...o,
          market_name: marketMap[o.market_id] || "—",
          buyer_name: buyer?.full_name || "Unknown",
          buyer_phone: buyer?.phone || "",
          buyer_email: buyer?.email || "",
          agent_name: agent?.full_name || "—",
          agent_phone: agent?.phone || "",
          agent_email: agent?.email || "",
          driver_name: driver?.name || "—",
          driver_phone: driver?.phone || "",
          driver_email: driver?.email || "",
          items_total: adjusted.buyerItemsTotal,
          seller_revenue: adjusted.sellerGross,
          system_commission: adjusted.platformFee,
          adjusted_agent_commission: adjusted.agentCommission,
          adjusted_total_commission: adjusted.totalCommission,
          refund_total: adjusted.refundTotal,
          _profileMap: profileMap,
        };
      }));
      setLoading(false);
    };
    fetchAll();
  }, []);

  const marketOptions = useMemo(() => {
    const set = new Set<string>();
    orders.forEach((o) => { if (o.market_name) set.add(o.market_name); });
    return Array.from(set).sort();
  }, [orders]);

  const statusOptions = useMemo(() => {
    const set = new Set<string>();
    orders.forEach((o) => set.add(o.status));
    return Array.from(set).sort();
  }, [orders]);

  const buyerOptions = useMemo(() => {
    const set = new Set<string>();
    orders.forEach((o) => { if (o.buyer_name && o.buyer_name !== "Unknown") set.add(o.buyer_name); });
    return Array.from(set).sort();
  }, [orders]);

  const driverOptions = useMemo(() => {
    const set = new Set<string>();
    orders.forEach((o) => { if (o.driver_name && o.driver_name !== "—") set.add(o.driver_name); });
    return Array.from(set).sort();
  }, [orders]);

  const agentOptions = useMemo(() => {
    const set = new Set<string>();
    orders.forEach((o) => { if (o.agent_name && o.agent_name !== "—") set.add(o.agent_name); });
    return Array.from(set).sort();
  }, [orders]);

  const filtered = useMemo(() => {
    return orders.filter((o) => {
      // Free search
      if (search) {
        const s = search.toLowerCase();
        const blob = `${o.id} ${o.buyer_name} ${o.agent_name} ${o.driver_name} ${o.market_name}`.toLowerCase();
        if (!blob.includes(s)) return false;
      }
      // Status filter
      if (statusFilter !== "all" && o.status !== statusFilter) return false;
      // Market filter
      if (marketFilter !== "all" && o.market_name !== marketFilter) return false;
      // Buyer filter
      if (buyerFilter !== "all" && o.buyer_name !== buyerFilter) return false;
      // Agent filter
      if (agentFilter !== "all") {
        if (agentFilter === "__none__") { if (o.assigned_agent_id) return false; }
        else if (o.agent_name !== agentFilter) return false;
      }
      // Driver filter
      if (driverFilter !== "all") {
        if (driverFilter === "__none__") { if (o.driver_id) return false; }
        else if (o.driver_name !== driverFilter) return false;
      }
      // Date range
      const refDate = new Date(o[dateField] || o.created_at);
      if (dateFrom && refDate < dateFrom) return false;
      if (dateTo) {
        const end = new Date(dateTo); end.setHours(23, 59, 59, 999);
        if (refDate > end) return false;
      }
      // Per-column filters
      for (const [key, value] of Object.entries(columnFilters)) {
        if (!value) continue;
        if (!String(o[key] ?? "").toLowerCase().includes(value.toLowerCase())) return false;
      }
      return true;
    });
  }, [orders, search, statusFilter, marketFilter, buyerFilter, agentFilter, driverFilter, dateField, dateFrom, dateTo, columnFilters]);

  const sorted = useMemo(() => {
    const dir = sortDir === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      const va = a[sortKey];
      const vb = b[sortKey];
      if (va == null && vb == null) return 0;
      if (va == null) return -1 * dir;
      if (vb == null) return 1 * dir;
      if (typeof va === "number" && typeof vb === "number") return (va - vb) * dir;
      if (sortKey === "created_at" || sortKey === "updated_at") {
        return (new Date(va).getTime() - new Date(vb).getTime()) * dir;
      }
      return String(va).localeCompare(String(vb)) * dir;
    });
  }, [filtered, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const paginated = sorted.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const totals = sorted.reduce((acc, o) => ({
    revenue: acc.revenue + o.total - (o.refund_total || 0),
    seller: acc.seller + o.seller_revenue,
    agent: acc.agent + (o.adjusted_agent_commission ?? 0),
    transport: acc.transport + (o.transport_fee || 0),
    system: acc.system + o.system_commission,
    refunds: acc.refunds + (o.refund_total || 0),
    count: acc.count + 1,
  }), { revenue: 0, seller: 0, agent: 0, transport: 0, system: 0, refunds: 0, count: 0 });

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else { setSortKey(key); setSortDir("desc"); }
  };

  const exportColumns: ExportColumn<any>[] = [
    { header: "Date", accessor: (r) => formatDateTimeForExport(r.created_at), width: 18 },
    { header: "Updated", accessor: (r) => formatDateTimeForExport(r.updated_at), width: 18 },
    { header: "Order ID", accessor: (r) => r.id, width: 38 },
    { header: "Market", accessor: "market_name", width: 18 },
    { header: "Buyer", accessor: "buyer_name", width: 22 },
    { header: "Buyer Phone", accessor: "buyer_phone", width: 16 },
    { header: "Buyer Email", accessor: "buyer_email", width: 24 },
    { header: "Agent", accessor: "agent_name", width: 22 },
    { header: "Agent Phone", accessor: "agent_phone", width: 16 },
    { header: "Agent Earning (RWF)", accessor: (r) => r.adjusted_agent_commission ?? 0, width: 18 },
    { header: "Driver", accessor: "driver_name", width: 22 },
    { header: "Driver Phone", accessor: "driver_phone", width: 16 },
    { header: "Total (RWF)", accessor: (r) => r.total ?? 0, width: 14 },
    { header: "Transport (RWF)", accessor: (r) => r.transport_fee ?? 0, width: 14 },
    { header: "System Commission (RWF)", accessor: (r) => r.system_commission ?? 0, width: 18 },
    { header: "Total Refunds (RWF)", accessor: (r) => r.refund_total ?? 0, width: 16 },
    { header: "Status", accessor: (r) => String(r.status || "").replace(/_/g, " "), width: 16 },
  ];

  const handleExport = (kind: "excel" | "pdf") => {
    const filename = `order-analysis-${new Date().toISOString().slice(0, 10)}`;
    if (kind === "excel") {
      exportToExcel(sorted, exportColumns, filename, "Order Analysis");
    } else {
      exportToPDF(sorted, exportColumns, filename, {
        title: "Order Analysis Report",
        subtitle: `${sorted.length} orders | Total Revenue: ${totals.revenue.toLocaleString()} RWF | Refunds: ${totals.refunds.toLocaleString()} RWF`,
        orientation: "landscape",
      });
    }
  };

  const openDetail = async (order: any) => {
    setDetailOrder(order);
    const [{ data: itemStatuses }, { data: refunds }] = await Promise.all([
      supabase.from("order_item_statuses").select("*").eq("order_id", order.id),
      supabase.from("refunds").select("*, refund_items(*)").eq("order_id", order.id),
    ]);
    setDetailItemStatuses(itemStatuses || []);
    setDetailRefunds(refunds || []);

    const cartItems = Array.isArray(order.cart_snapshot) ? order.cart_snapshot : [];
    const productIds = [...new Set(cartItems.map((ci: any) => ci.product_id).filter(Boolean))] as string[];
    let lsMap: Record<string, string> = {};
    if (productIds.length > 0) {
      const { data: listings } = await supabase
        .from("product_market_listings")
        .select("product_id, seller_id")
        .in("product_id", productIds)
        .eq("market_id", order.market_id);
      (listings || []).forEach((l: any) => { lsMap[l.product_id] = l.seller_id; });
    }
    setListingSellerMap(lsMap);

    const sellers = await resolveOrderSellers(order, itemStatuses || []);
    setSellerProfiles(sellers);
  };

  const getGroupedItems = (order: any) => {
    const refundSources = [
      ...detailRefunds.flatMap((r: any) => r.refund_items || []),
      ...detailItemStatuses.filter((s: any) => s.status === "not_available"),
    ];
    const adjusted = getAdjustedOrderFinancials(order, refundSources);

    const grouped: Record<string, { sellerName: string; sellerPhone: string; sellerEmail: string; items: any[]; sellerTotal: number; sellerNet: number; refundTotal: number; commissionTotal: number; commissionMode: string }> = {};
    adjusted.items.forEach((item: any) => {
      const sellerId = item.sellerId || listingSellerMap[item.productId] || "unknown";
      if (!grouped[sellerId]) {
        const sp = sellerProfiles[sellerId];
        const fallback = sellerId && sellerId !== "unknown" ? "Seller" : "Seller (unassigned)";
        grouped[sellerId] = { sellerName: sp?.full_name || fallback, sellerPhone: sp?.phone || "", sellerEmail: sp?.email || "", items: [], sellerTotal: 0, sellerNet: 0, refundTotal: 0, commissionTotal: 0, commissionMode: item.commissionMode || "buyer" };
      }
      grouped[sellerId].items.push({
        product_name: item.productName,
        note: item.note,
        quantity: item.quantity,
        sellerPrice: item.sellerPrice,
        buyerPrice: item.buyerPrice,
        isRefunded: item.isRefunded,
        refundAmt: item.refundAmt,
        commissionTotal: item.commissionTotal,
        sellerNetEarning: item.sellerNetEarning,
      });
      if (!item.isRefunded) {
        grouped[sellerId].sellerTotal += item.sellerLineTotal;
        grouped[sellerId].sellerNet += item.sellerNetEarning;
        grouped[sellerId].commissionTotal += item.commissionTotal;
      } else {
        grouped[sellerId].refundTotal += item.refundAmt;
      }
    });
    return { grouped, adjusted };
  };

  const clearFilters = () => {
    setSearch(""); setColumnFilters({}); setStatusFilter("all"); setMarketFilter("all");
    setBuyerFilter("all"); setAgentFilter("all"); setDriverFilter("all");
    setDateFrom(undefined); setDateTo(undefined); setPage(1);
  };

  if (loading) return <div className="flex justify-center py-20"><div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" /></div>;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-foreground">Order Financial Analysis</h2>
          <p className="text-sm text-muted-foreground">Filter, sort and export per-order revenue breakdown</p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => handleExport("excel")} className="rounded-lg">
            <FileSpreadsheet className="h-4 w-4 mr-1" /> Excel
          </Button>
          <Button size="sm" variant="outline" onClick={() => handleExport("pdf")} className="rounded-lg">
            <FileText className="h-4 w-4 mr-1" /> PDF
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6 mb-6">
        {[
          { label: "Orders (filtered)", value: totals.count, suffix: "" },
          { label: "Total Revenue", value: totals.revenue, suffix: "RWF", color: "text-primary" },
          { label: "Seller Revenue", value: totals.seller, suffix: "RWF" },
          { label: "Agent Earning", value: totals.agent, suffix: "RWF", color: "text-accent-foreground" },
          { label: "System Commission", value: totals.system, suffix: "RWF", color: "text-primary" },
          { label: "Total Refunds", value: totals.refunds, suffix: "RWF", color: "text-destructive" },
        ].map((s, i) => (
          <motion.div key={s.label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="rounded-xl border bg-card p-4 shadow-sm">
            <p className="text-xs text-muted-foreground">{s.label}</p>
            <p className={cn("text-lg font-bold", s.color || "text-foreground")}>{s.value.toLocaleString()} {s.suffix}</p>
          </motion.div>
        ))}
      </div>

      {/* Filters bar */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative max-w-xs flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Search orders, buyer, agent..." className="pl-10" />
        </div>

        <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v); setPage(1); }}>
          <SelectTrigger className="w-[160px]"><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {statusOptions.map((s) => <SelectItem key={s} value={s} className="capitalize">{s.replace(/_/g, " ")}</SelectItem>)}
          </SelectContent>
        </Select>

        <Select value={marketFilter} onValueChange={(v) => { setMarketFilter(v); setPage(1); }}>
          <SelectTrigger className="w-[160px]"><SelectValue placeholder="Market" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All markets</SelectItem>
            {marketOptions.map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}
          </SelectContent>
        </Select>

        <Select value={buyerFilter} onValueChange={(v) => { setBuyerFilter(v); setPage(1); }}>
          <SelectTrigger className="w-[160px]"><SelectValue placeholder="Buyer" /></SelectTrigger>
          <SelectContent className="max-h-[300px]">
            <SelectItem value="all">All buyers</SelectItem>
            {buyerOptions.map((b) => <SelectItem key={b} value={b}>{b}</SelectItem>)}
          </SelectContent>
        </Select>

        <Select value={agentFilter} onValueChange={(v) => { setAgentFilter(v); setPage(1); }}>
          <SelectTrigger className="w-[160px]"><SelectValue placeholder="Agent" /></SelectTrigger>
          <SelectContent className="max-h-[300px]">
            <SelectItem value="all">All agents</SelectItem>
            <SelectItem value="__none__">No agent</SelectItem>
            {agentOptions.map((a) => <SelectItem key={a} value={a}>{a}</SelectItem>)}
          </SelectContent>
        </Select>

        <Select value={driverFilter} onValueChange={(v) => { setDriverFilter(v); setPage(1); }}>
          <SelectTrigger className="w-[160px]"><SelectValue placeholder="Driver" /></SelectTrigger>
          <SelectContent className="max-h-[300px]">
            <SelectItem value="all">All drivers</SelectItem>
            <SelectItem value="__none__">No driver</SelectItem>
            {driverOptions.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}
          </SelectContent>
        </Select>

        <Select value={dateField} onValueChange={(v: any) => setDateField(v)}>
          <SelectTrigger className="w-[160px]"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="created_at">Date placed</SelectItem>
            <SelectItem value="updated_at">Last updated</SelectItem>
          </SelectContent>
        </Select>

        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" size="sm" className="rounded-lg">
              <CalendarIcon className="h-3.5 w-3.5 mr-1" /> {dateFrom ? format(dateFrom, "PP") : "From"}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0" align="start">
            <Calendar mode="single" selected={dateFrom} onSelect={(d) => { setDateFrom(d); setPage(1); }} className={cn("p-3 pointer-events-auto")} />
          </PopoverContent>
        </Popover>

        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" size="sm" className="rounded-lg">
              <CalendarIcon className="h-3.5 w-3.5 mr-1" /> {dateTo ? format(dateTo, "PP") : "To"}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0" align="start">
            <Calendar mode="single" selected={dateTo} onSelect={(d) => { setDateTo(d); setPage(1); }} className={cn("p-3 pointer-events-auto")} />
          </PopoverContent>
        </Popover>

        {(search || statusFilter !== "all" || marketFilter !== "all" || buyerFilter !== "all" || agentFilter !== "all" || driverFilter !== "all" || dateFrom || dateTo || Object.values(columnFilters).some(Boolean)) && (
          <Button variant="ghost" size="sm" onClick={clearFilters} className="rounded-lg">
            <X className="h-3.5 w-3.5 mr-1" /> Clear
          </Button>
        )}
      </div>

      <div className="overflow-x-auto rounded-xl border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/50">
              {COLUMNS.map((c) => (
                <th key={c.key} className="px-3 py-2 text-left font-semibold text-foreground whitespace-nowrap">
                  <button onClick={() => toggleSort(c.key)} className="inline-flex items-center gap-1 hover:text-primary">
                    {c.label}
                    <ArrowUpDown className={cn("h-3 w-3 opacity-50", sortKey === c.key && "opacity-100 text-primary")} />
                  </button>
                </th>
              ))}
              <th className="px-3 py-2"></th>
            </tr>
          </thead>
          <tbody>
            <AnimatePresence>
              {paginated.map((o) => (
                <motion.tr key={o.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="border-b hover:bg-muted/30 transition-colors">
                  <td className="px-3 py-2 text-xs whitespace-nowrap">{formatDateTimeForExport(o.created_at)}</td>
                  <td className="px-3 py-2 font-mono text-xs">#{o.id.slice(0, 8)}</td>
                  <td className="px-3 py-2 text-foreground">{o.market_name}</td>
                  <td className="px-3 py-2 text-foreground">{o.buyer_name}</td>
                  <td className="px-3 py-2 text-xs text-muted-foreground">{o.buyer_phone}</td>
                  <td className="px-3 py-2 text-foreground">{o.agent_name}</td>
                  <td className="px-3 py-2 text-xs text-muted-foreground">{o.agent_phone}</td>
                  <td className="px-3 py-2 text-foreground font-medium">{(o.adjusted_agent_commission ?? 0).toLocaleString()}</td>
                  <td className="px-3 py-2 text-foreground">{o.driver_name}</td>
                  <td className="px-3 py-2 text-xs text-muted-foreground">{o.driver_phone}</td>
                  <td className="px-3 py-2 font-bold text-foreground">{(o.total || 0).toLocaleString()}</td>
                  <td className="px-3 py-2 text-foreground">{(o.transport_fee || 0).toLocaleString()}</td>
                  <td className="px-3 py-2 text-primary font-semibold">{o.system_commission.toLocaleString()}</td>
                  <td className={cn("px-3 py-2 font-medium", o.refund_total > 0 ? "text-destructive" : "text-muted-foreground")}>{(o.refund_total || 0).toLocaleString()}</td>
                  <td className="px-3 py-2">
                    <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] capitalize">{o.status?.replace(/_/g, " ")}</span>
                  </td>
                  <td className="px-3 py-2 text-right">
                    <Button size="sm" variant="outline" className="h-7 text-xs rounded-lg" onClick={() => openDetail(o)}>
                      <Eye className="h-3 w-3 mr-1" /> Details
                    </Button>
                  </td>
                </motion.tr>
              ))}
            </AnimatePresence>
            {paginated.length === 0 && (
              <tr><td colSpan={COLUMNS.length + 1} className="px-4 py-8 text-center text-muted-foreground">
                <PieChart className="mx-auto h-10 w-10 opacity-20 mb-2" />
                No orders match the current filters
              </td></tr>
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="mt-4 flex items-center justify-between">
          <span className="text-sm text-muted-foreground">Page {page} of {totalPages} · {sorted.length} orders</span>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}><ChevronLeft className="h-4 w-4" /></Button>
            <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}><ChevronRight className="h-4 w-4" /></Button>
          </div>
        </div>
      )}

      {/* Detail Dialog */}
      <Dialog open={!!detailOrder} onOpenChange={() => setDetailOrder(null)}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Order #{detailOrder?.id.slice(0, 8)} — Financial Detail</DialogTitle><DialogDescription className="sr-only">Review the financial and fee details for this order.</DialogDescription></DialogHeader>
          {detailOrder && (() => {
            const { grouped, adjusted } = getGroupedItems(detailOrder);
            const totalRefunds = adjusted.refundTotal;

            return (
              <div className="space-y-5 text-sm">
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  <div className="rounded-lg border p-2">
                    <span className="text-[10px] text-muted-foreground block">Buyer</span>
                    <span className="font-medium">{detailOrder.buyer_name}</span>
                    {detailOrder.buyer_phone && <span className="text-[10px] text-muted-foreground block flex items-center gap-1"><Phone className="h-2.5 w-2.5" />{detailOrder.buyer_phone}</span>}
                    {detailOrder.buyer_email && <span className="text-[10px] text-muted-foreground block flex items-center gap-1"><Mail className="h-2.5 w-2.5" />{detailOrder.buyer_email}</span>}
                  </div>
                  <div className="rounded-lg border p-2">
                    <span className="text-[10px] text-muted-foreground block">Agent</span>
                    <span className="font-medium">{detailOrder.agent_name}</span>
                    {detailOrder.agent_phone && <span className="text-[10px] text-muted-foreground block flex items-center gap-1"><Phone className="h-2.5 w-2.5" />{detailOrder.agent_phone}</span>}
                    {detailOrder.agent_email && <span className="text-[10px] text-muted-foreground block flex items-center gap-1"><Mail className="h-2.5 w-2.5" />{detailOrder.agent_email}</span>}
                  </div>
                  <div className="rounded-lg border p-2">
                    <span className="text-[10px] text-muted-foreground block">Driver</span>
                    <span className="font-medium">{detailOrder.driver_name}</span>
                    {detailOrder.driver_phone && <span className="text-[10px] text-muted-foreground block flex items-center gap-1"><Phone className="h-2.5 w-2.5" />{detailOrder.driver_phone}</span>}
                    {detailOrder.driver_email && <span className="text-[10px] text-muted-foreground block flex items-center gap-1"><Mail className="h-2.5 w-2.5" />{detailOrder.driver_email}</span>}
                  </div>
                  <div className="rounded-lg border p-2"><span className="text-[10px] text-muted-foreground block">Status</span><span className="font-medium capitalize">{detailOrder.status.replace(/_/g, " ")}</span></div>
                  <div className="rounded-lg border p-2 bg-primary/5">
                    <span className="text-[10px] text-muted-foreground block">Commission Mode</span>
                    <span className="font-medium text-primary capitalize">{(detailOrder.commission_snapshot?.commission_mode || detailOrder.commission_snapshot?.mode || "—").replace(/_/g, " ")}</span>
                    {detailOrder.commission_snapshot?.method && <span className="text-[10px] text-muted-foreground block">{detailOrder.commission_snapshot.method}</span>}
                  </div>
                </div>

                {Object.entries(grouped).map(([sellerId, group]) => (
                  <div key={sellerId} className="rounded-xl border p-4">
                    <div className="mb-2">
                      <h4 className="font-semibold text-foreground">{group.sellerName}</h4>
                      <div className="flex flex-wrap gap-3 mt-1">
                        {group.sellerPhone && (<span className="flex items-center gap-1 text-xs text-muted-foreground"><Phone className="h-3 w-3" /> {group.sellerPhone}</span>)}
                        {group.sellerEmail && (<span className="flex items-center gap-1 text-xs text-muted-foreground"><Mail className="h-3 w-3" /> {group.sellerEmail}</span>)}
                      </div>
                    </div>
                    <table className="w-full text-xs">
                      <thead><tr className="border-b">
                        <th className="py-1 text-left">Product</th>
                        <th className="py-1 text-right">Qty</th>
                        <th className="py-1 text-right">Seller Price</th>
                        <th className="py-1 text-right">Buyer Price</th>
                        <th className="py-1 text-right">Status</th>
                      </tr></thead>
                      <tbody>
                        {group.items.map((item: any, idx: number) => (
                          <tr key={idx} className={`border-b ${item.isRefunded ? "bg-destructive/5" : ""}`}>
                            <td className="py-1.5">{item.product_name}<CartNoteDisplay note={item.note} /></td>
                            <td className="py-1.5 text-right">{item.quantity || 1}</td>
                            <td className="py-1.5 text-right">{item.sellerPrice.toLocaleString()}</td>
                            <td className="py-1.5 text-right">{item.buyerPrice.toLocaleString()}</td>
                            <td className="py-1.5 text-right">
                              {item.isRefunded ? (
                                <span className="text-destructive font-semibold">🔴 Refunded ({item.refundAmt.toLocaleString()})</span>
                              ) : (
                                <span className="text-primary">✅</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <div className="mt-2 flex flex-wrap justify-between gap-x-3 gap-y-1 text-xs">
                      <span className="text-muted-foreground">Seller Gross: <strong className="text-foreground">{group.sellerTotal.toLocaleString()} RWF</strong></span>
                      <span className="text-muted-foreground">Commission: <strong className="text-primary">{group.commissionTotal.toLocaleString()} RWF</strong></span>
                      {group.refundTotal > 0 && <span className="text-destructive">Refund: -{group.refundTotal.toLocaleString()} RWF</span>}
                      <span className="text-muted-foreground">Seller Net (after commission): <strong className="text-foreground">{group.sellerNet.toLocaleString()} RWF</strong></span>
                    </div>
                  </div>
                ))}

                <div className="rounded-xl border bg-muted/30 p-4 space-y-1">
                  <h4 className="font-semibold text-foreground mb-2">Order Summary (Refund-Adjusted)</h4>
                  <div className="flex justify-between"><span>Total Buyer Paid</span><strong>{(detailOrder.total || 0).toLocaleString()} RWF</strong></div>
                  <div className="flex justify-between"><span>Total Commission</span><strong className="text-primary">{adjusted.totalCommission.toLocaleString()} RWF</strong></div>
                  <div className="flex justify-between text-muted-foreground"><span>↳ Agent Fee</span><span>{adjusted.agentCommission.toLocaleString()} RWF</span></div>
                  <div className="flex justify-between text-muted-foreground"><span>↳ Platform Fee</span><span>{adjusted.platformFee.toLocaleString()} RWF</span></div>
                  <div className="flex justify-between text-muted-foreground"><span>Seller Net (after commission)</span><span>{adjusted.sellerNet.toLocaleString()} RWF</span></div>
                  <div className="flex justify-between text-muted-foreground"><span>Transport</span><span>{(detailOrder.transport_fee || 0).toLocaleString()} RWF</span></div>
                  {(detailOrder.distance_cost > 0 || detailOrder.quantity_fee > 0) && (
                    <div className="flex justify-between text-muted-foreground text-xs"><span>↳ Distance: {(detailOrder.distance_cost || 0).toLocaleString()} + Qty: {(detailOrder.quantity_fee || 0).toLocaleString()}</span></div>
                  )}
                  {totalRefunds > 0 && <div className="flex justify-between text-destructive"><span>Total Refunds</span><strong>-{totalRefunds.toLocaleString()} RWF</strong></div>}
                </div>
              </div>
            );
          })()}
          <DialogFooter><Button variant="outline" onClick={() => setDetailOrder(null)}>Close</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
