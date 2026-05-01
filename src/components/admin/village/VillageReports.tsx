import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FileSpreadsheet, FileText } from "lucide-react";
import { exportVillageOrdersExcel, exportVillageOrdersPDF, VillageOrderRow } from "@/lib/village-export";

const VillageReports = () => {
  const [orders, setOrders] = useState<any[]>([]);
  const [areas, setAreas] = useState<any[]>([]);
  const [vendors, setVendors] = useState<any[]>([]);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [areaFilter, setAreaFilter] = useState("");
  const [vendorFilter, setVendorFilter] = useState("");

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("village_orders")
        .select(`*, village_vendors(name, business_name, phone),
                 village_business_areas(name), village_sectors(name), village_districts(name)`)
        .order("created_at", { ascending: false });
      setOrders(data || []);
      supabase.from("village_business_areas").select("id, name").then(({ data }) => setAreas(data || []));
      supabase.from("village_vendors").select("id, name, business_name").then(({ data }) => setVendors(data || []));
    })();
  }, []);

  const filtered = useMemo(() => {
    return orders.filter((o) => {
      if (from && new Date(o.created_at) < new Date(from)) return false;
      if (to && new Date(o.created_at) > new Date(to + "T23:59:59")) return false;
      if (areaFilter && o.business_area_id !== areaFilter) return false;
      if (vendorFilter && o.vendor_id !== vendorFilter) return false;
      return true;
    });
  }, [orders, from, to, areaFilter, vendorFilter]);

  const rows: VillageOrderRow[] = filtered.map((o) => ({
    date: new Date(o.created_at).toLocaleString(),
    buyer: o.buyer_name,
    buyer_phone: o.buyer_phone,
    vendor: o.village_vendors?.business_name || o.village_vendors?.name || "",
    vendor_phone: o.village_vendors?.phone || "",
    district: o.village_districts?.name || "",
    sector: o.village_sectors?.name || "",
    business_area: o.village_business_areas?.name || "",
    subtotal: o.subtotal, transport: o.transport, commission: o.commission,
    total_paid: o.total_paid, refund: o.refund_amount, status: o.status,
  }));

  const totals = rows.reduce((a, r) => ({
    paid: a.paid + r.total_paid,
    refund: a.refund + r.refund,
    commission: a.commission + r.commission,
  }), { paid: 0, refund: 0, commission: 0 });

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <h3 className="font-semibold mb-3">Filters</h3>
        <div className="grid md:grid-cols-4 gap-2">
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          <Select value={areaFilter || "all"} onValueChange={(v) => setAreaFilter(v === "all" ? "" : v)}>
            <SelectTrigger><SelectValue placeholder="All areas" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All areas</SelectItem>
              {areas.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={vendorFilter || "all"} onValueChange={(v) => setVendorFilter(v === "all" ? "" : v)}>
            <SelectTrigger><SelectValue placeholder="All vendors" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All vendors</SelectItem>
              {vendors.map((v) => <SelectItem key={v.id} value={v.id}>{v.business_name || v.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="flex gap-2 mt-3">
          <Button variant="outline" onClick={() => exportVillageOrdersExcel(rows)}><FileSpreadsheet className="h-4 w-4 mr-2" /> Excel</Button>
          <Button variant="outline" onClick={() => exportVillageOrdersPDF(rows)}><FileText className="h-4 w-4 mr-2" /> PDF</Button>
        </div>
      </Card>

      <div className="grid md:grid-cols-3 gap-4">
        <Card className="p-4"><div className="text-sm text-muted-foreground">Total Sales</div><div className="text-2xl font-bold">{totals.paid} RWF</div></Card>
        <Card className="p-4"><div className="text-sm text-muted-foreground">Total Commission</div><div className="text-2xl font-bold">{totals.commission} RWF</div></Card>
        <Card className="p-4"><div className="text-sm text-muted-foreground">Total Refunds</div><div className="text-2xl font-bold text-destructive">{totals.refund} RWF</div></Card>
      </div>

      <Card className="p-4">
        <h3 className="font-semibold mb-3">Orders ({filtered.length})</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left">
                <th className="p-2">Date</th><th className="p-2">Buyer</th><th className="p-2">Vendor</th>
                <th className="p-2">Area</th><th className="p-2 text-right">Paid</th><th className="p-2 text-right">Refund</th><th className="p-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className="border-b">
                  <td className="p-2">{r.date}</td><td className="p-2">{r.buyer}</td><td className="p-2">{r.vendor}</td>
                  <td className="p-2">{r.business_area}</td><td className="p-2 text-right">{r.total_paid}</td>
                  <td className="p-2 text-right text-destructive">{r.refund}</td><td className="p-2">{r.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
};

export default VillageReports;
