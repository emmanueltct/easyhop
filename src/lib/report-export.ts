import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

export type ExportColumn<T = any> = {
  header: string;
  /** Key on row OR accessor returning the cell value */
  accessor: keyof T | ((row: T) => any);
  /** Optional width hint (chars) for Excel autosize */
  width?: number;
};

function getCellValue<T>(row: T, col: ExportColumn<T>) {
  if (typeof col.accessor === "function") return (col.accessor as (r: T) => any)(row);
  return (row as any)[col.accessor];
}

export function exportToExcel<T>(
  rows: T[],
  columns: ExportColumn<T>[],
  filename: string,
  sheetName = "Report",
) {
  const data = rows.map((row) => {
    const obj: Record<string, any> = {};
    columns.forEach((col) => {
      const value = getCellValue(row, col);
      obj[col.header] = value instanceof Date ? value.toISOString() : value ?? "";
    });
    return obj;
  });

  const worksheet = XLSX.utils.json_to_sheet(data, { header: columns.map((c) => c.header) });
  worksheet["!cols"] = columns.map((c) => ({ wch: c.width ?? Math.max(12, c.header.length + 2) }));

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31));
  XLSX.writeFile(workbook, filename.endsWith(".xlsx") ? filename : `${filename}.xlsx`);
}

export function exportToPDF<T>(
  rows: T[],
  columns: ExportColumn<T>[],
  filename: string,
  options: { title?: string; orientation?: "portrait" | "landscape"; subtitle?: string } = {},
) {
  const doc = new jsPDF({ orientation: options.orientation ?? "landscape", unit: "pt", format: "a4" });

  if (options.title) {
    doc.setFontSize(14);
    doc.text(options.title, 40, 36);
  }
  if (options.subtitle) {
    doc.setFontSize(9);
    doc.setTextColor(110);
    doc.text(options.subtitle, 40, 52);
    doc.setTextColor(0);
  }

  autoTable(doc, {
    startY: options.title ? 64 : 40,
    head: [columns.map((c) => c.header)],
    body: rows.map((row) =>
      columns.map((col) => {
        const value = getCellValue(row, col);
        if (value instanceof Date) return value.toLocaleString();
        return value == null ? "" : String(value);
      }),
    ),
    styles: { fontSize: 7, cellPadding: 3 },
    headStyles: { fillColor: [34, 95, 64], textColor: 255 },
    alternateRowStyles: { fillColor: [245, 245, 245] },
  });

  doc.save(filename.endsWith(".pdf") ? filename : `${filename}.pdf`);
}

export function formatDateTimeForExport(value?: string | null) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-GB", {
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false,
  });
}

/** Generic predicate testing a row against a per-column text filter map */
export function matchColumnFilters<T>(row: T, filters: Record<string, string>, columnAccessors: Record<string, (row: T) => any>) {
  return Object.entries(filters).every(([key, query]) => {
    if (!query) return true;
    const value = columnAccessors[key]?.(row);
    return String(value ?? "").toLowerCase().includes(query.toLowerCase());
  });
}

export function sortRows<T>(rows: T[], sortKey: string | null, sortDir: "asc" | "desc", accessor?: (row: T) => any) {
  if (!sortKey) return rows;
  const get = accessor ?? ((r: any) => r[sortKey]);
  const direction = sortDir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const va = get(a);
    const vb = get(b);
    if (va == null && vb == null) return 0;
    if (va == null) return -1 * direction;
    if (vb == null) return 1 * direction;
    if (typeof va === "number" && typeof vb === "number") return (va - vb) * direction;
    const da = new Date(va).getTime();
    const db = new Date(vb).getTime();
    if (!Number.isNaN(da) && !Number.isNaN(db) && typeof va === "string" && typeof vb === "string" && /\d{4}-\d{2}-\d{2}/.test(va)) {
      return (da - db) * direction;
    }
    return String(va).localeCompare(String(vb)) * direction;
  });
}
