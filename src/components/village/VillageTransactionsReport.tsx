import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { FileSpreadsheet, FileText } from "lucide-react";
import {
  exportVillageOrdersExcel, exportVillageOrdersPDF,
  exportVillageItemsExcel, exportVillageItemsPDF,
} from "@/lib/village-export";
import { embeddedUnitMarkup, vendorPricingFromRow, type VendorPricingConfig } from "@/lib/village-pricing";

type Props = {
  /** Filter mode: vendor sees orders to their shop; buyer sees their own orders */
  scope: { vendorId?: string; buyerUserId?: string; buyerPhone?: string };
  title?: string;
  /** Optional preloaded orders (skip Supabase query — useful for public tracking links). */
  preloadedOrders?: any[];
};

const VillageTransactionsReport = ({ scope, title = "Transaction Report", preloadedOrders }: Props) => {
  const [orders, setOrders] = useState<any[]>(preloadedOrders || []);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (preloadedOrders) { setOrders(preloadedOrders); return; }
    (async () => {
      let q = supabase
        .from("village_orders")
        .select(`*, village_vendors(name, business_name, phone),
                 village_business_areas(name), village_sectors(name), village_districts(name),
                 village_order_items(*)`)
        .order("created_at", { ascending: false });

      if (scope.vendorId) q = q.eq("vendor_id", scope.vendorId);
      if (scope.buyerUserId) q = q.eq("buyer_user_id", scope.buyerUserId);
      else if (scope.buyerPhone) {
        const digits = scope.buyerPhone.replace(/\D/g, "");
        q = q.filter("buyer_phone", "ilike", `%${digits.slice(-9)}%`);
      }

      const { data } = await q;
      setOrders(data || []);
    })();
  }, [scope.vendorId, scope.buyerUserId, scope.buyerPhone, preloadedOrders]);

  const filtered = useMemo(() => orders.filter((o) => {
    if (from && new Date(o.created_at) < new Date(from)) return false;
    if (to && new Date(o.created_at) > new Date(to + "T23:59:59")) return false;
    if (search) {
      const hay = `${o.buyer_name} ${o.buyer_phone} ${o.tracking_code} ${o.village_vendors?.business_name || ""} ${(o.village_order_items || []).map((i: any) => i.product_name).join(" ")}`.toLowerCase();
      if (!hay.includes(search.toLowerCase())) return false;
    }
    return true;
  }), [orders, from, to, search]);

  // Compute commission split per order based on pricing_snapshot
  // Embedded mode: buyer pays the commission (it's baked into product price),
  // and vendor's earnings exclude it (subtotal already includes commission).
  const computeShares = (o: any) => {
    const cfg = o.pricing_snapshot?.config || {};
    const payer = o.commission_payer || cfg.commission_payer || "buyer";
    const comm = Number(o.commission) || 0;
    const isEmbedded = payer === "embedded";
    const buyerShare = payer === "buyer" || isEmbedded ? comm
      : payer === "shared" ? Math.round((comm * Number(cfg.commission_buyer_share ?? 50)) / 100)
      : 0;
    const vendorShare = payer === "vendor" || isEmbedded ? comm
      : payer === "shared" ? comm - buyerShare
      : 0;
    const sub = Number(o.subtotal) || 0;
    const refund = Number(o.refund_amount) || 0;
    // Seller earning excludes transport, commission share, and refunds
    const sellerEarning = sub - vendorShare - refund;
    return { payer, buyerShare, vendorShare, sellerEarning, totalCommission: comm };
  };

  /** Allocate commission proportionally to each item's line total (largest remainder). */
  const allocateItemCommission = (items: any[], totalComm: number, sub: number) => {
    if (totalComm <= 0 || sub <= 0) return items.map(() => 0);
    const raw = items.map((it) => (Number(it.total) || 0) * totalComm / sub);
    const floors = raw.map((x) => Math.floor(x));
    let used = floors.reduce((a, b) => a + b, 0);
    const remainders = raw.map((x, i) => ({ i, r: x - Math.floor(x) }))
      .sort((a, b) => b.r - a.r);
    let leftover = totalComm - used;
    const result = [...floors];
    for (let k = 0; k < remainders.length && leftover > 0; k++) {
      result[remainders[k].i] += 1;
      leftover--;
    }
    return result;
  };

  const isVendorScope = !!scope.vendorId;
  const isBuyerScope = !!(scope.buyerUserId || scope.buyerPhone);

  const orderRows = filtered.map((o) => {
    const s = computeShares(o);
    return {
      date: new Date(o.created_at).toLocaleString(),
      buyer: o.buyer_name,
      buyer_phone: o.buyer_phone,
      vendor: o.village_vendors?.business_name || o.village_vendors?.name || "",
      vendor_phone: o.village_vendors?.phone || "",
      district: o.village_districts?.name || "",
      sector: o.village_sectors?.name || "",
      business_area: o.village_business_areas?.name || "",
      subtotal: o.subtotal, transport: o.transport,
      commission: isVendorScope ? s.vendorShare : o.commission,
      commissionPayer: s.payer,
      sellerEarning: s.sellerEarning,
      total_paid: o.total_paid, refund: o.refund_amount,
      final_paid: (o.total_paid || 0) - (o.refund_amount || 0),
      status: o.status,
    } as any;
  });

  const itemRows = filtered.flatMap((o) => {
    const s = computeShares(o);
    const items = o.village_order_items || [];
    const sub = Number(o.subtotal) || 0;
    const itemComms = allocateItemCommission(items, s.totalCommission, sub);
    const cfg: VendorPricingConfig = vendorPricingFromRow(o.pricing_snapshot?.config || {});
    return items.map((it: any, idx: number) => {
      const itemComm = itemComms[idx] || 0;
      const refund = Number(it.refund_amount) || 0;
      const qty = Number(it.quantity) || 1;
      const unitPrice = Number(it.unit_price) || 0;

      // Per-unit commission split (separate vendor unit price from commission portion)
      let perUnitComm = 0;
      if (s.payer === "embedded") {
        if (cfg.commission_mode === "global_percentage") {
          const p = Number(cfg.commission_percent) || 0;
          perUnitComm = Math.round((unitPrice * p) / (100 + p));
        } else if (cfg.commission_mode === "fixed") {
          perUnitComm = Math.max(0, Number(cfg.commission_fixed_amount) || 0);
        } else {
          perUnitComm = Math.round(itemComm / qty);
        }
      } else {
        perUnitComm = Math.round(itemComm / qty);
      }
      const vendorUnitPrice = s.payer === "embedded" ? unitPrice - perUnitComm : unitPrice;
      const lineTotal = Number(it.total) || unitPrice * qty;
      const vendorLineTotal = vendorUnitPrice * qty;

      // Seller earning per item: vendor's net portion - refund
      const itemVendorComm = s.payer === "vendor" || s.payer === "embedded" ? itemComm
        : s.payer === "shared" ? itemComm - Math.round(itemComm * Number(o.pricing_snapshot?.config?.commission_buyer_share ?? 50) / 100)
        : 0;
      const itemSellerEarning = vendorLineTotal - (s.payer === "embedded" ? 0 : itemVendorComm) - refund;
      return {
        date: new Date(o.created_at).toLocaleString(),
        product: it.product_name,
        quantity: qty,
        unit: it.unit,
        unit_price: vendorUnitPrice,
        buyer_unit_price: unitPrice,
        per_unit_commission: perUnitComm,
        line_total: vendorLineTotal,
        buyer_line_total: lineTotal,
        vendor: o.village_vendors?.business_name || o.village_vendors?.name || "",
        vendor_phone: o.village_vendors?.phone || "",
        buyer: o.buyer_name,
        buyer_phone: o.buyer_phone,
        district: o.village_districts?.name || "",
        sector: o.village_sectors?.name || "",
        business_area: o.village_business_areas?.name || "",
        subtotal: o.subtotal, transport: o.transport,
        commission: isVendorScope ? itemVendorComm : itemComm,
        commissionPayer: s.payer,
        sellerEarning: itemSellerEarning,
        grand_total: o.total_paid, refund,
        final_paid: (o.total_paid || 0) - (o.refund_amount || 0),
        status: it.unavailable ? "refunded" : o.status,
      } as any;
    });
  });

  const totals = orderRows.reduce((a, r) => ({
    paid: a.paid + r.total_paid,
    refund: a.refund + r.refund,
    commission: a.commission + r.commission,
    sellerEarning: a.sellerEarning + r.sellerEarning,
    final: a.final + r.final_paid,
  }), { paid: 0, refund: 0, commission: 0, sellerEarning: 0, final: 0 });

  // For vendor scope: hide commission column when vendor pays no commission on every order
  const vendorPaysAnyComm = isVendorScope && orderRows.some((r) => r.commissionPayer === "vendor" || r.commissionPayer === "shared" || r.commissionPayer === "embedded");
  const showCommission = !isVendorScope || vendorPaysAnyComm;
  // Buyers don't need to see commission column (it's part of what they paid)
  const showCommissionCol = showCommission && !isBuyerScope;

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <h3 className="font-semibold mb-3">{title}</h3>
        <div className="grid md:grid-cols-3 gap-2">
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          <Input placeholder="Search product, buyer, tracking…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </Card>

      <div className={`grid gap-3 ${isVendorScope ? "md:grid-cols-5" : "md:grid-cols-4"}`}>
        <Card className="p-4"><div className="text-xs text-muted-foreground">Total Paid</div><div className="text-lg font-bold">{totals.paid.toLocaleString()} RWF</div></Card>
        {showCommission && (
          <Card className="p-4">
            <div className="text-xs text-muted-foreground">{isVendorScope ? "Your commission" : "Commission"}</div>
            <div className="text-lg font-bold">{totals.commission.toLocaleString()} RWF</div>
          </Card>
        )}
        {isVendorScope && (
          <Card className="p-4"><div className="text-xs text-muted-foreground">Your earnings</div><div className="text-lg font-bold text-primary">{totals.sellerEarning.toLocaleString()} RWF</div></Card>
        )}
        <Card className="p-4"><div className="text-xs text-muted-foreground">Refunds</div><div className="text-lg font-bold text-destructive">{totals.refund.toLocaleString()} RWF</div></Card>
        <Card className="p-4"><div className="text-xs text-muted-foreground">Final</div><div className="text-lg font-bold text-primary">{totals.final.toLocaleString()} RWF</div></Card>
      </div>

      <Tabs defaultValue="transactions">
        <TabsList>
          <TabsTrigger value="transactions">Transactions <Badge variant="secondary" className="ml-2">{itemRows.length}</Badge></TabsTrigger>
          <TabsTrigger value="orders">Orders <Badge variant="secondary" className="ml-2">{orderRows.length}</Badge></TabsTrigger>
        </TabsList>

        <TabsContent value="transactions">
          <Card className="p-4">
            <div className="flex justify-end gap-2 mb-3">
              <Button variant="outline" size="sm" onClick={() => exportVillageItemsExcel(itemRows)}><FileSpreadsheet className="h-4 w-4 mr-2" /> Excel</Button>
              <Button variant="outline" size="sm" onClick={() => exportVillageItemsPDF(itemRows)}><FileText className="h-4 w-4 mr-2" /> PDF</Button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-left">
                    <th className="p-2">Date</th>
                    <th className="p-2">Product</th>
                    <th className="p-2 text-right">Qty</th>
                    <th className="p-2">Unit</th>
                    <th className="p-2 text-right">{isBuyerScope ? "Unit price" : "Vendor price"}</th>
                    {!isBuyerScope && <th className="p-2 text-right">Comm/unit</th>}
                    <th className="p-2 text-right">{isBuyerScope ? "Line" : "Vendor line"}</th>
                    {!scope.vendorId && !isBuyerScope && <th className="p-2">Vendor</th>}
                    {!isBuyerScope && <th className="p-2">Buyer</th>}
                    {showCommissionCol && <th className="p-2 text-right">Comm</th>}
                    {isVendorScope && <th className="p-2 text-right">Earning</th>}
                    <th className="p-2 text-right">Refund</th>
                    {isBuyerScope && <th className="p-2 text-right">Paid</th>}
                    <th className="p-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {itemRows.map((r, i) => (
                    <tr key={i} className={`border-b ${r.refund > 0 ? "bg-destructive/5" : ""}`}>
                      <td className="p-2 whitespace-nowrap">{r.date}</td>
                      <td className={`p-2 ${r.refund > 0 ? "line-through" : ""}`}>{r.product}</td>
                      <td className="p-2 text-right">{r.quantity}</td>
                      <td className="p-2">{r.unit}</td>
                      <td className="p-2 text-right">{isBuyerScope ? r.buyer_unit_price : r.unit_price}</td>
                      {!isBuyerScope && <td className="p-2 text-right text-muted-foreground">{r.per_unit_commission || ""}</td>}
                      <td className="p-2 text-right">{isBuyerScope ? r.buyer_line_total : r.line_total}</td>
                      {!scope.vendorId && !isBuyerScope && <td className="p-2">{r.vendor}<div className="text-[10px] text-muted-foreground">{r.vendor_phone}</div></td>}
                      {!isBuyerScope && <td className="p-2">{r.buyer}<div className="text-[10px] text-muted-foreground">{r.buyer_phone}</div></td>}
                      {showCommissionCol && <td className="p-2 text-right">{r.commission || ""}</td>}
                      {isVendorScope && <td className="p-2 text-right text-primary font-medium">{r.sellerEarning}</td>}
                      <td className="p-2 text-right text-destructive">{r.refund || ""}</td>
                      {isBuyerScope && <td className="p-2 text-right font-medium">{(r.buyer_line_total || 0) - (r.refund || 0)}</td>}
                      <td className="p-2"><Badge variant={r.status === "refunded" || r.status === "unavailable" ? "destructive" : "secondary"}>{r.status}</Badge></td>
                    </tr>
                  ))}
                  {itemRows.length === 0 && <tr><td colSpan={12} className="p-8 text-center text-muted-foreground">No transactions yet.</td></tr>}
                </tbody>
              </table>
            </div>
          </Card>
        </TabsContent>

        <TabsContent value="orders">
          <Card className="p-4">
            <div className="flex justify-end gap-2 mb-3">
              <Button variant="outline" size="sm" onClick={() => exportVillageOrdersExcel(orderRows)}><FileSpreadsheet className="h-4 w-4 mr-2" /> Excel</Button>
              <Button variant="outline" size="sm" onClick={() => exportVillageOrdersPDF(orderRows)}><FileText className="h-4 w-4 mr-2" /> PDF</Button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-left">
                    <th className="p-2">Date</th>
                    {!scope.buyerUserId && !scope.buyerPhone && <th className="p-2">Buyer</th>}
                    {!scope.vendorId && <th className="p-2">Vendor</th>}
                    <th className="p-2 text-right">Sub</th>
                    <th className="p-2 text-right">Trans</th>
                    {showCommissionCol && <th className="p-2 text-right">{isVendorScope ? "Comm (you)" : "Comm"}</th>}
                    {isVendorScope && <th className="p-2 text-right">Earnings</th>}
                    <th className="p-2 text-right">Paid</th>
                    <th className="p-2 text-right">Refund</th>
                    <th className="p-2 text-right">Final</th>
                    <th className="p-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {orderRows.map((r, i) => (
                    <tr key={i} className={`border-b ${r.refund > 0 ? "bg-destructive/5" : ""}`}>
                      <td className="p-2 whitespace-nowrap">{r.date}</td>
                      {!scope.buyerUserId && !scope.buyerPhone && <td className="p-2">{r.buyer}<div className="text-[10px] text-muted-foreground">{r.buyer_phone}</div></td>}
                      {!scope.vendorId && <td className="p-2">{r.vendor}</td>}
                      <td className="p-2 text-right">{r.subtotal}</td>
                      <td className="p-2 text-right">{r.transport}</td>
                      {showCommissionCol && <td className="p-2 text-right">{r.commission}</td>}
                      {isVendorScope && <td className="p-2 text-right text-primary font-medium">{r.sellerEarning}</td>}
                      <td className="p-2 text-right font-medium">{r.total_paid}</td>
                      <td className="p-2 text-right text-destructive">{r.refund || ""}</td>
                      <td className="p-2 text-right font-semibold">{r.final_paid}</td>
                      <td className="p-2"><Badge variant="secondary">{r.status}</Badge></td>
                    </tr>
                  ))}
                  {orderRows.length === 0 && <tr><td colSpan={10} className="p-8 text-center text-muted-foreground">No orders yet.</td></tr>}
                </tbody>
              </table>
            </div>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default VillageTransactionsReport;
