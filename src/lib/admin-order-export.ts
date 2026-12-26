import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { formatDateTime } from "@/lib/formatters";

type JsonRecord = Record<string, unknown>;

const recordOf = (value: unknown): JsonRecord => value && typeof value === "object" ? value as JsonRecord : {};
const amount = (value: unknown) => Number(value || 0);
const rwf = (value: number) => `${value.toLocaleString()} RWF`;

const statusLabels: Record<string, string> = {
  pending_payment: "Pending payment",
  payment_confirmed: "Payment confirmed",
  assigned_to_agent: "Assigned to agent",
  shopping: "Agent shopping",
  packed: "Packed",
  in_delivery: "In delivery",
  delivered: "Delivered",
  buyer_confirmed: "Buyer confirmed",
  cancelled: "Cancelled",
};

export function exportAdminOrderPDF(order: JsonRecord) {
  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  doc.setFontSize(20);
  doc.setTextColor(34, 95, 64);
  doc.text("ORDER RECEIPT", 40, 44);
  doc.setTextColor(0);
  doc.setFontSize(10);
  doc.text(`Order #${String(order.id || "")}`, 40, 64);
  doc.text(`Date: ${formatDateTime(String(order.created_at || ""))}`, 40, 80);

  let cursorY = 98;
  const addSection = (title: string, rows: [string, unknown][]) => {
    autoTable(doc, {
      startY: cursorY,
      head: [[title, ""]],
      body: rows.map(([label, value]) => [label, value == null || value === "" ? "—" : String(value)]),
      styles: { fontSize: 9, cellPadding: 5, overflow: "linebreak" },
      headStyles: { fillColor: [34, 95, 64], textColor: 255 },
      columnStyles: { 0: { cellWidth: 135 }, 1: { cellWidth: pageWidth - 215 } },
      margin: { left: 40, right: 40 },
    });
    cursorY = ((doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? cursorY) + 12;
  };

  addSection("CUSTOMER", [
    ["Name", order.user_name], ["Phone", order.user_phone], ["Email", order.user_email],
  ]);
  addSection("ORDER", [
    ["Status", statusLabels[String(order.status)] || order.status],
    ["Assigned agent", order.agent_name || "Not assigned"],
    ["Market", order.market_name || "Unknown market"],
  ]);
  addSection("DELIVERY", [
    ["Delivery method", order.fulfillment_type], ["Recipient", order.recipient_name], ["Recipient phone", order.recipient_phone],
    ["Delivery location", order.delivery_address || order.formatted_address || order.street_address],
    ["District", order.district], ["Sector", order.sector], ["Cell", order.cell], ["Village", order.village],
    ["Delivery instructions", order.additional_delivery_instructions || order.delivery_description],
    ["Pickup note", order.pickup_note],
  ]);

  const items = Array.isArray(order.cart_snapshot) ? order.cart_snapshot.map(recordOf) : [];
  const itemTotal = items.reduce((sum, item) => sum + amount(item.unit_price ?? item.price) * amount(item.quantity ?? 1), 0);
  autoTable(doc, {
    startY: cursorY,
    head: [["Product ordered", "Qty / Unit", "Unit price", "Line total"]],
    body: items.map(item => {
      const quantity = amount(item.quantity ?? 1);
      const unitPrice = amount(item.unit_price ?? item.price);
      return [
        String(item.product_name || item.name || item.title || "Product"),
        `${quantity} ${String(item.unit || item.option_title || "")}`.trim(),
        rwf(unitPrice),
        rwf(unitPrice * quantity),
      ];
    }),
    styles: { fontSize: 8, cellPadding: 5, overflow: "linebreak" },
    headStyles: { fillColor: [34, 95, 64], textColor: 255 },
    margin: { left: 40, right: 40 },
  });
  cursorY = ((doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? cursorY) + 12;

  const productTotal = order.subtotal == null ? itemTotal : amount(order.subtotal);
  const transportTotal = amount(order.transport_fee);
  const serviceFees = order.extra_fees_total == null ? amount(order.packing_fee) : amount(order.extra_fees_total);
  const paidStatuses = new Set(["payment_confirmed", "assigned_to_agent", "shopping", "packed", "in_delivery", "delivered", "buyer_confirmed"]);
  const amountPaid = order.payment_amount == null
    ? paidStatuses.has(String(order.status)) || Boolean(order.payment_tx_id) ? amount(order.total) : 0
    : amount(order.payment_amount);
  addSection("PAYMENT SUMMARY", [
    ["Products total", rwf(productTotal)],
    ["Transport cost", rwf(transportTotal)],
    ["Packaging and other service fees", rwf(serviceFees)],
    ["Total paid", rwf(amountPaid)],
    ...(amountPaid === 0 && order.total != null ? [["Order total", rwf(amount(order.total))] as [string, unknown]] : []),
    ["Payment reference", order.payment_tx_id || "—"],
  ]);

  doc.setFontSize(9);
  doc.setTextColor(90);
  doc.text("Thank you for your order.", 40, Math.min(cursorY + 4, doc.internal.pageSize.getHeight() - 32));
  doc.save(`order-receipt-${order.id}.pdf`);
}
