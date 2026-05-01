import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { FileSpreadsheet, FileText } from "lucide-react";
import {
  exportVillageOrdersExcel, exportVillageOrdersPDF,
  exportVillageItemsExcel, exportVillageItemsPDF,
  VillageOrderRow, VillageItemRow,
} from "@/lib/village-export";

const VillageReports = () => {
  const [orders, setOrders] = useState<any[]>([]);
  const [districts, setDistricts] = useState<any[]>([]);
  const [sectors, setSectors] = useState<any[]>([]);
  const [areas, setAreas] = useState<any[]>([]);
  const [vendors, setVendors] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);

  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [districtFilter, setDistrictFilter] = useState("");
  const [sectorFilter, setSectorFilter] = useState("");
  const [areaFilter, setAreaFilter] = useState("");
  const [vendorFilter, setVendorFilter] = useState("");
  const [productFilter, setProductFilter] = useState("");
  const [buyerSearch, setBuyerSearch] = useState("");

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("village_orders")
        .select(`*, village_vendors(name, business_name, phone),
                 village_business_areas(name), village_sectors(name), village_districts(name),
                 village_order_items(*)`)
        .order("created_at", { ascending: false });
      setOrders(data || []);
      const [d, s, a, v, p] = await Promise.all([
        supabase.from("village_districts").select("id,name").order("name"),
        supabase.from("village_sectors").select("id,name,district_id").order("name"),
        supabase.from("village_business_areas").select("id,name,sector_id").order("name"),
        supabase.from("village_vendors").select("id,name,business_name").order("name"),
        supabase.from("village_products").select("id,name").order("name"),
      ]);
      setDistricts(d.data || []); setSectors(s.data || []); setAreas(a.data || []);
      setVendors(v.data || []); setProducts(p.data || []);
    })();
  }, []);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (from && new Date(o.created_at) < new Date(from)) return false;
      if (to && new Date(o.created_at) > new Date(to + "T23:59:59")) return false;
      if (districtFilter && o.district_id !== districtFilter) return false;
      if (sectorFilter && o.sector_id !== sectorFilter) return false;
      if (areaFilter && o.business_area_id !== areaFilter) return false;
      if (vendorFilter && o.vendor_id !== vendorFilter) return false;
      if (buyerSearch && !`${o.buyer_name} ${o.buyer_phone}`.toLowerCase().includes(buyerSearch.toLowerCase())) return false;
      if (productFilter) {
        const has = (o.village_order_items || []).some((it: any) => it.product_id === productFilter);
        if (!has) return false;
      }
      return true;
    });
  }, [orders, from, to, districtFilter, sectorFilter, areaFilter, vendorFilter, productFilter, buyerSearch]);

  const orderRows: VillageOrderRow[] = filteredOrders.map((o) => ({
    date: new Date(o.created_at).toLocaleString(),
    buyer: o.buyer_name,
    buyer_phone: o.buyer_phone,
    vendor: o.village_vendors?.business_name || o.village_vendors?.name || "",
    vendor_phone: o.village_vendors?.phone || "",
    district: o.village_districts?.name || "",
    sector: o.village_sectors?.name || "",
    business_area: o.village_business_areas?.name || "",
    subtotal: o.subtotal, transport: o.transport, commission: o.commission,
    total_paid: o.total_paid, refund: o.refund_amount,
    final_paid: o.total_paid - (o.refund_amount || 0),
    status: o.status,
  }));

  const itemRows: VillageItemRow[] = filteredOrders.flatMap((o) =>
    (o.village_order_items || [])
      .filter((it: any) => !productFilter || it.product_id === productFilter)
      .map((it: any) => ({
        date: new Date(o.created_at).toLocaleString(),
        product: it.product_name,
        quantity: Number(it.quantity),
        unit: it.unit,
        unit_price: it.unit_price,
        line_total: it.total,
        vendor: o.village_vendors?.business_name || o.village_vendors?.name || "",
        vendor_phone: o.village_vendors?.phone || "",
        buyer: o.buyer_name,
        buyer_phone: o.buyer_phone,
        district: o.village_districts?.name || "",
        sector: o.village_sectors?.name || "",
        business_area: o.village_business_areas?.name || "",
        subtotal: o.subtotal, transport: o.transport, commission: o.commission,
        grand_total: o.total_paid, refund: it.refund_amount || 0,
        final_paid: o.total_paid - (o.refund_amount || 0),
        status: it.unavailable ? "unavailable" : o.status,
      }))
  );

  const totals = orderRows.reduce((a, r) => ({
    paid: a.paid + r.total_paid,
    refund: a.refund + r.refund,
    commission: a.commission + r.commission,
    final: a.final + r.final_paid,
  }), { paid: 0, refund: 0, commission: 0, final: 0 });

  const visibleSectors = districtFilter ? sectors.filter((s) => s.district_id === districtFilter) : sectors;
  const visibleAreas = sectorFilter
    ? areas.filter((a) => a.sector_id === sectorFilter)
    : districtFilter
      ? areas.filter((a) => visibleSectors.some((s) => s.id === a.sector_id))
      : areas;

  const reset = () => {
    setFrom(""); setTo(""); setDistrictFilter(""); setSectorFilter("");
    setAreaFilter(""); setVendorFilter(""); setProductFilter(""); setBuyerSearch("");
  };

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-semibold">Filters</h3>
          <Button variant="ghost" size="sm" onClick={reset}>Reset</Button>
        </div>
        <div className="grid md:grid-cols-3 lg:grid-cols-4 gap-2">
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} placeholder="From" />
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} placeholder="To" />
          <Input placeholder="Search buyer name/phone" value={buyerSearch} onChange={(e) => setBuyerSearch(e.target.value)} />
          <Select value={districtFilter || "all"} onValueChange={(v) => { setDistrictFilter(v === "all" ? "" : v); setSectorFilter(""); setAreaFilter(""); }}>
            <SelectTrigger><SelectValue placeholder="District" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All districts</SelectItem>
              {districts.map((d) => <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={sectorFilter || "all"} onValueChange={(v) => { setSectorFilter(v === "all" ? "" : v); setAreaFilter(""); }}>
            <SelectTrigger><SelectValue placeholder="Sector" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All sectors</SelectItem>
              {visibleSectors.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={areaFilter || "all"} onValueChange={(v) => setAreaFilter(v === "all" ? "" : v)}>
            <SelectTrigger><SelectValue placeholder="Business area" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All areas</SelectItem>
              {visibleAreas.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={vendorFilter || "all"} onValueChange={(v) => setVendorFilter(v === "all" ? "" : v)}>
            <SelectTrigger><SelectValue placeholder="Vendor" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All vendors</SelectItem>
              {vendors.map((v) => <SelectItem key={v.id} value={v.id}>{v.business_name || v.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={productFilter || "all"} onValueChange={(v) => setProductFilter(v === "all" ? "" : v)}>
            <SelectTrigger><SelectValue placeholder="Product" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All products</SelectItem>
              {products.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </Card>

      <div className="grid md:grid-cols-4 gap-4">
        <Card className="p-4"><div className="text-sm text-muted-foreground">Total Sales (paid)</div><div className="text-2xl font-bold">{totals.paid.toLocaleString()} RWF</div></Card>
        <Card className="p-4"><div className="text-sm text-muted-foreground">Commission</div><div className="text-2xl font-bold">{totals.commission.toLocaleString()} RWF</div></Card>
        <Card className="p-4"><div className="text-sm text-muted-foreground">Refunds</div><div className="text-2xl font-bold text-destructive">{totals.refund.toLocaleString()} RWF</div></Card>
        <Card className="p-4"><div className="text-sm text-muted-foreground">Final Paid</div><div className="text-2xl font-bold text-primary">{totals.final.toLocaleString()} RWF</div></Card>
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
                    <th className="p-2 text-right">Unit price</th>
                    <th className="p-2">Vendor</th>
                    <th className="p-2">Buyer</th>
                    <th className="p-2 text-right">Subtotal</th>
                    <th className="p-2 text-right">Transport</th>
                    <th className="p-2 text-right">Commission</th>
                    <th className="p-2 text-right">Grand</th>
                    <th className="p-2 text-right">Refund</th>
                    <th className="p-2 text-right">Final</th>
                    <th className="p-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {itemRows.map((r, i) => (
                    <tr key={i} className={`border-b ${r.refund > 0 ? "bg-destructive/5" : ""}`}>
                      <td className="p-2 whitespace-nowrap">{r.date}</td>
                      <td className="p-2">{r.product}</td>
                      <td className="p-2 text-right">{r.quantity}</td>
                      <td className="p-2">{r.unit}</td>
                      <td className="p-2 text-right">{r.unit_price}</td>
                      <td className="p-2">{r.vendor}<div className="text-[10px] text-muted-foreground">{r.vendor_phone}</div></td>
                      <td className="p-2">{r.buyer}<div className="text-[10px] text-muted-foreground">{r.buyer_phone}</div></td>
                      <td className="p-2 text-right">{r.subtotal}</td>
                      <td className="p-2 text-right">{r.transport}</td>
                      <td className="p-2 text-right">{r.commission}</td>
                      <td className="p-2 text-right font-medium">{r.grand_total}</td>
                      <td className="p-2 text-right text-destructive">{r.refund || ""}</td>
                      <td className="p-2 text-right font-semibold">{r.final_paid}</td>
                      <td className="p-2"><Badge variant={r.status === "unavailable" ? "destructive" : "secondary"}>{r.status}</Badge></td>
                    </tr>
                  ))}
                  {itemRows.length === 0 && <tr><td colSpan={14} className="p-8 text-center text-muted-foreground">No transactions match filters.</td></tr>}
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
                    <th className="p-2">Date</th><th className="p-2">Buyer</th><th className="p-2">Vendor</th>
                    <th className="p-2">District/Sector/Area</th>
                    <th className="p-2 text-right">Sub</th>
                    <th className="p-2 text-right">Trans</th>
                    <th className="p-2 text-right">Comm</th>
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
                      <td className="p-2">{r.buyer}<div className="text-[10px] text-muted-foreground">{r.buyer_phone}</div></td>
                      <td className="p-2">{r.vendor}<div className="text-[10px] text-muted-foreground">{r.vendor_phone}</div></td>
                      <td className="p-2">{r.district}/{r.sector}/{r.business_area}</td>
                      <td className="p-2 text-right">{r.subtotal}</td>
                      <td className="p-2 text-right">{r.transport}</td>
                      <td className="p-2 text-right">{r.commission}</td>
                      <td className="p-2 text-right font-medium">{r.total_paid}</td>
                      <td className="p-2 text-right text-destructive">{r.refund || ""}</td>
                      <td className="p-2 text-right font-semibold">{r.final_paid}</td>
                      <td className="p-2"><Badge variant="secondary">{r.status}</Badge></td>
                    </tr>
                  ))}
                  {orderRows.length === 0 && <tr><td colSpan={11} className="p-8 text-center text-muted-foreground">No orders match filters.</td></tr>}
                </tbody>
              </table>
            </div>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default VillageReports;
