import { useState, useEffect, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Search, ChevronLeft, ChevronRight, ArrowUpDown, FileSpreadsheet, FileText, CalendarIcon, X, Receipt, Phone, Mail } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { motion, AnimatePresence } from "framer-motion";
import { format } from "date-fns";
import { getAdjustedOrderFinancials } from "@/lib/order-financials";
import { exportToExcel, exportToPDF, formatDateTimeForExport, type ExportColumn } from "@/lib/report-export";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 15;

type Role = "admin" | "seller";

interface TransactionRow {
  order_id: string;
  order_short: string;
  date: string;
  market_name: string;
  buyer_name: string;
  buyer_phone: string;
  buyer_email: string;
  seller_id: string;
  seller_name: string;
  seller_phone: string;
  seller_email: string;
  product_name: string;
  variation_id: string;
  quantity: number;
  unit: string;
  unit_price_buyer: number;
  unit_price_seller: number;
  amount_paid: number;
  buyer_commission: number;       // what the buyer pays in commission (admin only)
  seller_commission: number;      // what the seller pays in commission (always visible to seller when applicable)
  total_commission: number;       // sum (admin only)
  commission_visible: boolean;    // true for admin OR for seller when they actually pay commission
  seller_earning: number;         // role-adjusted
  status: string;
  is_refunded: boolean;
  commission_mode: string;
}

type SortKey = keyof TransactionRow;

// Admin sees buyer + seller + total commission columns; sellers only see seller-relevant fields.
const ADMIN_COLUMNS: { key: SortKey; label: string }[] = [
  { key: "date", label: "Date" },
  { key: "order_short", label: "Order" },
  { key: "market_name", label: "Market" },
  { key: "buyer_name", label: "Buyer" },
  { key: "buyer_phone", label: "Buyer Phone" },
  { key: "seller_name", label: "Seller" },
  { key: "seller_phone", label: "Seller Phone" },
  { key: "product_name", label: "Product" },
  { key: "quantity", label: "Qty" },
  { key: "amount_paid", label: "Amount Paid" },
  { key: "buyer_commission", label: "Buyer Commission" },
  { key: "seller_commission", label: "Seller Commission" },
  { key: "total_commission", label: "Total Commission" },
  { key: "seller_earning", label: "Seller Earning" },
  { key: "status", label: "Status" },
];

const SELLER_COLUMNS: { key: SortKey; label: string }[] = [
  { key: "date", label: "Date" },
  { key: "order_short", label: "Order" },
  { key: "market_name", label: "Market" },
  { key: "product_name", label: "Product" },
  { key: "quantity", label: "Qty" },
  { key: "unit_price_seller", label: "Seller Price" },
  { key: "seller_commission", label: "Commission Payable" },
  { key: "seller_earning", label: "Earnings After Commission" },
  { key: "status", label: "Status" },
];

interface Props {
  viewerRole: Role;
  /** When viewerRole === "seller", only items belonging to this user_id are shown */
  sellerId?: string;
}

export default function TransactionsReport({ viewerRole, sellerId }: Props) {
  const [rows, setRows] = useState<TransactionRow[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [columnFilters, setColumnFilters] = useState<Record<string, string>>({});
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [marketFilter, setMarketFilter] = useState<string>("all");
  const [sellerFilter, setSellerFilter] = useState<string>("all");
  const [buyerFilter, setBuyerFilter] = useState<string>("all");
  const [productFilter, setProductFilter] = useState<string>("all");
  const [sortKey, setSortKey] = useState<SortKey>("date");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [dateFrom, setDateFrom] = useState<Date | undefined>();
  const [dateTo, setDateTo] = useState<Date | undefined>();

  useEffect(() => {
    const fetchAll = async () => {
      setLoading(true);
      const [{ data: ordersData }, { data: profiles }, { data: allRefunds }, { data: allItemStatuses }, { data: marketsData }, { data: listingsData }] = await Promise.all([
        supabase.from("orders").select("*").in("status", ["in_delivery", "delivered", "buyer_confirmed", "packed", "shopping"]).order("created_at", { ascending: false }),
        supabase.from("profiles").select("user_id, full_name, phone, email"),
        supabase.from("refunds").select("*, refund_items(*)"),
        supabase.from("order_item_statuses").select("*"),
        supabase.from("markets").select("id, name"),
        supabase.from("product_market_listings").select("product_id, market_id, seller_id"),
      ]);

      const profileMap: Record<string, any> = {};
      (profiles || []).forEach((p: any) => { profileMap[p.user_id] = p; });
      const marketMap: Record<string, string> = {};
      (marketsData || []).forEach((m: any) => { marketMap[m.id] = m.name; });

      // listing seller map keyed by `${product_id}|${market_id}` -> seller_id
      const listingSellerMap: Record<string, string> = {};
      (listingsData || []).forEach((l: any) => {
        listingSellerMap[`${l.product_id}|${l.market_id}`] = l.seller_id;
      });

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

      const out: TransactionRow[] = [];
      (ordersData || []).forEach((order: any) => {
        const refundSources = [
          ...(refundsByOrder[order.id] || []).flatMap((r: any) => r.refund_items || []),
          ...((statusesByOrder[order.id] || []).filter((s: any) => s.status === "not_available")),
        ];
        const adjusted = getAdjustedOrderFinancials(order, refundSources);
        const buyer = profileMap[order.user_id];
        const commissionMode = order?.commission_snapshot?.commission_mode || order?.commission_snapshot?.mode || "buyer";

        adjusted.items.forEach((item: any) => {
          const resolvedSellerId = item.sellerId || listingSellerMap[`${item.productId}|${order.market_id}`] || "";

          // If seller view, only include their items
          if (viewerRole === "seller" && sellerId && resolvedSellerId !== sellerId) return;

          const seller = profileMap[resolvedSellerId];
          const isRefunded = item.isRefunded;
          // status from order_item_statuses
          const matchedStatus = (statusesByOrder[order.id] || []).find((s: any) =>
            s.variation_id === item.variationId && s.product_name === item.productName,
          );
          const itemStatus = isRefunded
            ? "refunded"
            : (matchedStatus?.status || (order.status === "shopping" ? "pending" : "picked"));

          // Commission visibility:
          // - admin: sees buyer commission, seller commission, and total
          // - seller: only sees seller_commission (when they actually pay it under seller/shared modes)
          const sellerOwesCommission = commissionMode === "seller" || commissionMode === "shared";
          const buyerOwesCommission = commissionMode === "buyer" || commissionMode === "shared" || commissionMode === "embedded";

          const buyerCommissionAmt = isRefunded ? 0 : (buyerOwesCommission ? (item.buyerCommissionTotal ?? 0) : 0);
          const sellerCommissionAmt = isRefunded ? 0 : (sellerOwesCommission ? (item.sellerCommissionTotal > 0 ? item.sellerCommissionTotal : (item.commissionTotal ?? 0)) : 0);
          const totalCommissionAmt = isRefunded ? 0 : (item.commissionTotal ?? (buyerCommissionAmt + sellerCommissionAmt));

          const showCommission = viewerRole === "admin" || sellerOwesCommission;
          const sellerEarning = isRefunded ? 0 : (item.sellerNetEarning ?? item.sellerLineTotal);

          out.push({
            order_id: order.id,
            order_short: `#${order.id.slice(0, 8)}`,
            date: order.created_at,
            market_name: marketMap[order.market_id] || "—",
            buyer_name: buyer?.full_name || "Unknown",
            buyer_phone: buyer?.phone || "",
            buyer_email: buyer?.email || "",
            seller_id: resolvedSellerId,
            seller_name: seller?.full_name || (resolvedSellerId ? "Seller" : "—"),
            seller_phone: seller?.phone || "",
            seller_email: seller?.email || "",
            product_name: item.productName || "—",
            variation_id: item.variationId || "",
            quantity: item.quantity || 1,
            unit: item.unit || "",
            unit_price_buyer: item.buyerPrice || 0,
            unit_price_seller: item.sellerPrice || 0,
            amount_paid: isRefunded ? 0 : (item.buyerLineTotal || 0),
            buyer_commission: buyerCommissionAmt,
            seller_commission: sellerCommissionAmt,
            total_commission: totalCommissionAmt,
            commission_visible: showCommission,
            seller_earning: sellerEarning,
            status: itemStatus,
            is_refunded: isRefunded,
            commission_mode: commissionMode,
          });
        });
      });

      setRows(out);
      setLoading(false);
    };
    fetchAll();
  }, [viewerRole, sellerId]);

  const marketOptions = useMemo(() => Array.from(new Set(rows.map((r) => r.market_name).filter(Boolean))).sort(), [rows]);
  const statusOptions = useMemo(() => Array.from(new Set(rows.map((r) => r.status))).sort(), [rows]);
  const sellerOptions = useMemo(() => Array.from(new Set(rows.map((r) => r.seller_name).filter((n) => n && n !== "—"))).sort(), [rows]);
  const buyerOptions = useMemo(() => Array.from(new Set(rows.map((r) => r.buyer_name).filter((n) => n && n !== "Unknown"))).sort(), [rows]);
  const productOptions = useMemo(() => Array.from(new Set(rows.map((r) => r.product_name).filter((n) => n && n !== "—"))).sort(), [rows]);

  const filtered = useMemo(() => {
    return rows.filter((r) => {
      if (search) {
        const s = search.toLowerCase();
        const blob = `${r.order_id} ${r.buyer_name} ${r.seller_name} ${r.product_name} ${r.market_name}`.toLowerCase();
        if (!blob.includes(s)) return false;
      }
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (marketFilter !== "all" && r.market_name !== marketFilter) return false;
      if (sellerFilter !== "all" && r.seller_name !== sellerFilter) return false;
      if (buyerFilter !== "all" && r.buyer_name !== buyerFilter) return false;
      if (productFilter !== "all" && r.product_name !== productFilter) return false;
      const refDate = new Date(r.date);
      if (dateFrom && refDate < dateFrom) return false;
      if (dateTo) {
        const end = new Date(dateTo); end.setHours(23, 59, 59, 999);
        if (refDate > end) return false;
      }
      for (const [key, value] of Object.entries(columnFilters)) {
        if (!value) continue;
        if (!String((r as any)[key] ?? "").toLowerCase().includes(value.toLowerCase())) return false;
      }
      return true;
    });
  }, [rows, search, statusFilter, marketFilter, sellerFilter, buyerFilter, productFilter, dateFrom, dateTo, columnFilters]);

  const sorted = useMemo(() => {
    const dir = sortDir === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      const va = (a as any)[sortKey];
      const vb = (b as any)[sortKey];
      if (va == null && vb == null) return 0;
      if (va == null) return -1 * dir;
      if (vb == null) return 1 * dir;
      if (typeof va === "number" && typeof vb === "number") return (va - vb) * dir;
      if (sortKey === "date") return (new Date(va).getTime() - new Date(vb).getTime()) * dir;
      return String(va).localeCompare(String(vb)) * dir;
    });
  }, [filtered, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const paginated = sorted.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const totals = sorted.reduce((acc, r) => ({
    paid: acc.paid + r.amount_paid,
    buyer_commission: acc.buyer_commission + r.buyer_commission,
    seller_commission: acc.seller_commission + r.seller_commission,
    total_commission: acc.total_commission + r.total_commission,
    earning: acc.earning + r.seller_earning,
    qty: acc.qty + (r.is_refunded ? 0 : r.quantity),
    refunded: acc.refunded + (r.is_refunded ? 1 : 0),
    rows: acc.rows + 1,
  }), { paid: 0, buyer_commission: 0, seller_commission: 0, total_commission: 0, earning: 0, qty: 0, refunded: 0, rows: 0 });

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else { setSortKey(key); setSortDir("desc"); }
  };

  const exportColumns: ExportColumn<TransactionRow>[] = viewerRole === "admin" ? [
    { header: "Date", accessor: (r) => formatDateTimeForExport(r.date), width: 18 },
    { header: "Order ID", accessor: "order_id", width: 38 },
    { header: "Market", accessor: "market_name", width: 16 },
    { header: "Buyer", accessor: "buyer_name", width: 22 },
    { header: "Buyer Phone", accessor: "buyer_phone", width: 16 },
    { header: "Buyer Email", accessor: "buyer_email", width: 24 },
    { header: "Seller", accessor: "seller_name", width: 22 },
    { header: "Seller Phone", accessor: "seller_phone", width: 16 },
    { header: "Seller Email", accessor: "seller_email", width: 24 },
    { header: "Product", accessor: "product_name", width: 22 },
    { header: "Quantity", accessor: "quantity", width: 8 },
    { header: "Unit", accessor: "unit", width: 8 },
    { header: "Buyer Unit Price (RWF)", accessor: "unit_price_buyer", width: 14 },
    { header: "Seller Unit Price (RWF)", accessor: "unit_price_seller", width: 14 },
    { header: "Amount Paid (RWF)", accessor: "amount_paid", width: 14 },
    { header: "Buyer Commission (RWF)", accessor: "buyer_commission", width: 14 },
    { header: "Seller Commission (RWF)", accessor: "seller_commission", width: 14 },
    { header: "Total Commission (RWF)", accessor: "total_commission", width: 14 },
    { header: "Seller Earning (RWF)", accessor: "seller_earning", width: 16 },
    { header: "Status", accessor: "status", width: 12 },
    { header: "Commission Mode", accessor: "commission_mode", width: 14 },
  ] : [
    { header: "Date", accessor: (r) => formatDateTimeForExport(r.date), width: 18 },
    { header: "Order ID", accessor: "order_id", width: 38 },
    { header: "Market", accessor: "market_name", width: 16 },
    { header: "Product", accessor: "product_name", width: 22 },
    { header: "Quantity", accessor: "quantity", width: 8 },
    { header: "Unit", accessor: "unit", width: 8 },
    { header: "Seller Unit Price (RWF)", accessor: "unit_price_seller", width: 14 },
    { header: "Commission Payable (RWF)", accessor: "seller_commission", width: 16 },
    { header: "Earnings After Commission (RWF)", accessor: "seller_earning", width: 18 },
    { header: "Status", accessor: "status", width: 12 },
  ];

  const handleExport = (kind: "excel" | "pdf") => {
    const filename = `transactions-${viewerRole}-${new Date().toISOString().slice(0, 10)}`;
    if (kind === "excel") {
      exportToExcel(sorted, exportColumns, filename, "Transactions");
    } else {
      exportToPDF(sorted, exportColumns, filename, {
        title: "Transactions Report",
        subtitle: viewerRole === "admin"
          ? `${sorted.length} lines | Paid: ${totals.paid.toLocaleString()} RWF | Buyer Comm: ${totals.buyer_commission.toLocaleString()} | Seller Comm: ${totals.seller_commission.toLocaleString()} | Total Comm: ${totals.total_commission.toLocaleString()} | Seller Earning: ${totals.earning.toLocaleString()} RWF`
          : `${sorted.length} lines | Commission Payable: ${totals.seller_commission.toLocaleString()} RWF | Earnings: ${totals.earning.toLocaleString()} RWF`,
        orientation: "landscape",
      });
    }
  };

  const clearFilters = () => {
    setSearch(""); setColumnFilters({}); setStatusFilter("all"); setMarketFilter("all");
    setSellerFilter("all"); setBuyerFilter("all"); setProductFilter("all");
    setDateFrom(undefined); setDateTo(undefined); setPage(1);
  };

  if (loading) return <div className="flex justify-center py-20"><div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" /></div>;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-foreground">Transactions Report</h2>
          <p className="text-sm text-muted-foreground">
            Per-product, per-seller transaction breakdown
            {viewerRole === "seller" && " · You see only your items"}
          </p>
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

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5 mb-6">
        {(viewerRole === "admin" ? [
          { label: "Lines", value: totals.rows, suffix: "" },
          { label: "Total Paid", value: totals.paid, suffix: "RWF", color: "text-primary" },
          { label: "Buyer Commission", value: totals.buyer_commission, suffix: "RWF", color: "text-accent-foreground" },
          { label: "Seller Commission", value: totals.seller_commission, suffix: "RWF", color: "text-accent-foreground" },
          { label: "Total Commission", value: totals.total_commission, suffix: "RWF", color: "text-primary" },
          { label: "Seller Earning", value: totals.earning, suffix: "RWF", color: "text-foreground" },
          { label: "Refunded Lines", value: totals.refunded, suffix: "", color: "text-destructive" },
        ] : [
          { label: "Lines", value: totals.rows, suffix: "" },
          { label: "Commission Payable", value: totals.seller_commission, suffix: "RWF", color: "text-accent-foreground" },
          { label: "Earnings After Commission", value: totals.earning, suffix: "RWF", color: "text-foreground" },
          { label: "Refunded Lines", value: totals.refunded, suffix: "", color: "text-destructive" },
        ]).map((s, i) => (
          <motion.div key={s.label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="rounded-xl border bg-card p-4 shadow-sm">
            <p className="text-xs text-muted-foreground">{s.label}</p>
            <p className={cn("text-lg font-bold", s.color || "text-foreground")}>{typeof s.value === "number" ? s.value.toLocaleString() : s.value} {s.suffix}</p>
          </motion.div>
        ))}
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative max-w-xs flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Search order, buyer, seller, product..." className="pl-10" />
        </div>

        <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v); setPage(1); }}>
          <SelectTrigger className="w-[150px]"><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {statusOptions.map((s) => <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>)}
          </SelectContent>
        </Select>

        <Select value={marketFilter} onValueChange={(v) => { setMarketFilter(v); setPage(1); }}>
          <SelectTrigger className="w-[160px]"><SelectValue placeholder="Market" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All markets</SelectItem>
            {marketOptions.map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}
          </SelectContent>
        </Select>

        {viewerRole === "admin" && (
          <Select value={sellerFilter} onValueChange={(v) => { setSellerFilter(v); setPage(1); }}>
            <SelectTrigger className="w-[160px]"><SelectValue placeholder="Seller" /></SelectTrigger>
            <SelectContent className="max-h-[300px]">
              <SelectItem value="all">All sellers</SelectItem>
              {sellerOptions.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
            </SelectContent>
          </Select>
        )}

        <Select value={buyerFilter} onValueChange={(v) => { setBuyerFilter(v); setPage(1); }}>
          <SelectTrigger className="w-[160px]"><SelectValue placeholder="Buyer" /></SelectTrigger>
          <SelectContent className="max-h-[300px]">
            <SelectItem value="all">All buyers</SelectItem>
            {buyerOptions.map((b) => <SelectItem key={b} value={b}>{b}</SelectItem>)}
          </SelectContent>
        </Select>

        <Select value={productFilter} onValueChange={(v) => { setProductFilter(v); setPage(1); }}>
          <SelectTrigger className="w-[160px]"><SelectValue placeholder="Product" /></SelectTrigger>
          <SelectContent className="max-h-[300px]">
            <SelectItem value="all">All products</SelectItem>
            {productOptions.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}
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

        {(search || statusFilter !== "all" || marketFilter !== "all" || sellerFilter !== "all" || buyerFilter !== "all" || productFilter !== "all" || dateFrom || dateTo || Object.values(columnFilters).some(Boolean)) && (
          <Button variant="ghost" size="sm" onClick={clearFilters} className="rounded-lg">
            <X className="h-3.5 w-3.5 mr-1" /> Clear
          </Button>
        )}
      </div>

      <div className="overflow-x-auto rounded-xl border">
        {(() => {
          const COLS = viewerRole === "admin" ? ADMIN_COLUMNS : SELLER_COLUMNS;
          const numericKeys: SortKey[] = ["amount_paid", "buyer_commission", "seller_commission", "total_commission", "seller_earning", "unit_price_buyer", "unit_price_seller", "quantity"];
          const renderCell = (r: TransactionRow, key: SortKey) => {
            if (key === "date") return <span className="text-xs whitespace-nowrap">{formatDateTimeForExport(r.date)}</span>;
            if (key === "order_short") return <span className="font-mono text-xs">{r.order_short}</span>;
            if (key === "quantity") return <>{r.quantity}{r.unit && <span className="text-xs text-muted-foreground"> {r.unit}</span>}</>;
            if (key === "status") {
              return (
                <span className={cn("rounded-full px-2 py-0.5 text-[10px] capitalize",
                  r.is_refunded ? "bg-destructive/10 text-destructive" :
                  r.status === "picked" ? "bg-primary/10 text-primary" :
                  "bg-muted text-muted-foreground")}>
                  {r.status}
                </span>
              );
            }
            if (key === "buyer_commission" || key === "seller_commission" || key === "total_commission") {
              if (!r.commission_visible && key !== "buyer_commission") return <span className="text-muted-foreground">—</span>;
              const v = (r as any)[key] as number;
              if (!v || v <= 0) return <span className="text-muted-foreground">—</span>;
              return <span className={cn("text-primary")}>{v.toLocaleString()}</span>;
            }
            if (numericKeys.includes(key)) return <>{((r as any)[key] as number).toLocaleString()}</>;
            return <>{(r as any)[key]}</>;
          };
          const totalsByKey: Partial<Record<SortKey, number>> = {
            amount_paid: totals.paid,
            buyer_commission: totals.buyer_commission,
            seller_commission: totals.seller_commission,
            total_commission: totals.total_commission,
            seller_earning: totals.earning,
            quantity: totals.qty,
          };
          return (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/50">
                  {COLS.map((c) => (
                    <th key={c.key} className="px-3 py-2 text-left font-semibold text-foreground whitespace-nowrap">
                      <button onClick={() => toggleSort(c.key)} className="inline-flex items-center gap-1 hover:text-primary">
                        {c.label}
                        <ArrowUpDown className={cn("h-3 w-3 opacity-50", sortKey === c.key && "opacity-100 text-primary")} />
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <AnimatePresence>
                  {paginated.map((r, idx) => (
                    <motion.tr key={`${r.order_id}-${r.variation_id}-${r.seller_id}-${idx}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className={cn("border-b hover:bg-muted/30 transition-colors", r.is_refunded && "bg-destructive/5")}>
                      {COLS.map((c) => (
                        <td key={c.key} className={cn("px-3 py-2", numericKeys.includes(c.key) && "text-right")}>
                          {renderCell(r, c.key)}
                        </td>
                      ))}
                    </motion.tr>
                  ))}
                </AnimatePresence>
                {paginated.length === 0 && (
                  <tr><td colSpan={COLS.length} className="px-4 py-8 text-center text-muted-foreground">
                    <Receipt className="mx-auto h-10 w-10 opacity-20 mb-2" />
                    No transactions match the current filters
                  </td></tr>
                )}
              </tbody>
              <tfoot>
                <tr className="border-t-2 bg-muted/40 font-semibold">
                  {COLS.map((c, i) => {
                    const t = totalsByKey[c.key];
                    if (i === 0) return <td key={c.key} className="px-3 py-2 text-xs">Totals ({sorted.length} lines · refunded {totals.refunded})</td>;
                    if (t != null) return <td key={c.key} className={cn("px-3 py-2", numericKeys.includes(c.key) && "text-right")}>{t.toLocaleString()}</td>;
                    return <td key={c.key} className="px-3 py-2 text-xs text-muted-foreground">—</td>;
                  })}
                </tr>
              </tfoot>
            </table>
          );
        })()}
      </div>

      {totalPages > 1 && (
        <div className="mt-4 flex items-center justify-between">
          <span className="text-sm text-muted-foreground">Page {page} of {totalPages} · {sorted.length} lines</span>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}><ChevronLeft className="h-4 w-4" /></Button>
            <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}><ChevronRight className="h-4 w-4" /></Button>
          </div>
        </div>
      )}
    </div>
  );
}
