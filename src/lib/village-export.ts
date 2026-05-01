import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

export type VillageOrderRow = {
  date: string;
  buyer: string;
  buyer_phone: string;
  vendor: string;
  vendor_phone: string;
  district: string;
  sector: string;
  business_area: string;
  subtotal: number;
  transport: number;
  commission: number;
  total_paid: number;
  refund: number;
  status: string;
};

export const exportVillageOrdersExcel = (rows: VillageOrderRow[], filename = "village-orders.xlsx") => {
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Orders");
  XLSX.writeFile(wb, filename);
};

export const exportVillageOrdersPDF = (rows: VillageOrderRow[], filename = "village-orders.pdf") => {
  const doc = new jsPDF({ orientation: "landscape" });
  doc.setFontSize(14);
  doc.text("Village Shopping — Orders Report", 14, 14);
  autoTable(doc, {
    startY: 20,
    head: [["Date", "Buyer", "Phone", "Vendor", "Area", "Subtotal", "Transport", "Commission", "Paid", "Refund", "Status"]],
    body: rows.map((r) => [
      r.date,
      r.buyer,
      r.buyer_phone,
      r.vendor,
      `${r.district}/${r.sector}/${r.business_area}`,
      r.subtotal,
      r.transport,
      r.commission,
      r.total_paid,
      r.refund,
      r.status,
    ]),
    styles: { fontSize: 8 },
  });
  const totals = rows.reduce(
    (acc, r) => ({
      subtotal: acc.subtotal + r.subtotal,
      transport: acc.transport + r.transport,
      commission: acc.commission + r.commission,
      paid: acc.paid + r.total_paid,
      refund: acc.refund + r.refund,
    }),
    { subtotal: 0, transport: 0, commission: 0, paid: 0, refund: 0 }
  );
  const finalY = (doc as any).lastAutoTable.finalY || 20;
  doc.setFontSize(10);
  doc.text(
    `Totals — Subtotal: ${totals.subtotal} | Transport: ${totals.transport} | Commission: ${totals.commission} | Paid: ${totals.paid} | Refund: ${totals.refund}`,
    14,
    finalY + 10
  );
  doc.save(filename);
};
