import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import { isoDate } from "./download";

export interface PDFColumn<T> {
  header: string;
  accessor: (row: T) => string | number | null | undefined;
}

export interface PDFReportOptions<T> {
  title: string;
  subtitle?: string;
  generatedAt?: Date;
  columns: PDFColumn<T>[];
  rows: T[];
  emptyMessage?: string;
}

const EMERALD = "#059669";
const GRAY_700 = "#374151";
const GRAY_500 = "#6B7280";
const MARGIN_X = 14;
const DEFAULT_EMPTY_MESSAGE = "No data available for this report.";

function formatCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  return String(value);
}

export function buildReportPDF<T>(opts: PDFReportOptions<T>): jsPDF {
  const {
    title,
    subtitle,
    generatedAt = new Date(),
    columns,
    rows,
    emptyMessage = DEFAULT_EMPTY_MESSAGE,
  } = opts;

  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor(GRAY_700);
  doc.text(title, MARGIN_X, 18);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(GRAY_500);
  const dateText = `Generated ${isoDate(generatedAt)}`;
  const dateWidth = doc.getTextWidth(dateText);
  doc.text(dateText, pageWidth - MARGIN_X - dateWidth, 18);

  let cursorY = 22;
  if (subtitle) {
    doc.setFontSize(10);
    doc.setTextColor(GRAY_500);
    doc.text(subtitle, MARGIN_X, cursorY + 4);
    cursorY += 6;
  }

  doc.setDrawColor(EMERALD);
  doc.setLineWidth(0.6);
  doc.line(MARGIN_X, cursorY + 4, pageWidth - MARGIN_X, cursorY + 4);
  cursorY += 10;

  if (rows.length === 0) {
    doc.setFont("helvetica", "italic");
    doc.setFontSize(11);
    doc.setTextColor(GRAY_500);
    doc.text(emptyMessage, MARGIN_X, cursorY + 6);
    return doc;
  }

  const head = [columns.map((c) => c.header)];
  const body = rows.map((row) => columns.map((c) => formatCell(c.accessor(row))));

  autoTable(doc, {
    head,
    body,
    startY: cursorY,
    margin: { left: MARGIN_X, right: MARGIN_X },
    styles: { fontSize: 9, cellPadding: 2.5, textColor: GRAY_700 },
    headStyles: {
      fillColor: EMERALD,
      textColor: "#FFFFFF",
      fontStyle: "bold",
    },
    alternateRowStyles: { fillColor: "#F9FAFB" },
    didDrawPage: () => {
      const pageNumber = doc.getNumberOfPages();
      const pageHeight = doc.internal.pageSize.getHeight();
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(GRAY_500);
      doc.text(
        `Page ${pageNumber}`,
        pageWidth - MARGIN_X,
        pageHeight - 8,
        { align: "right" }
      );
    },
  });

  return doc;
}

export function downloadPDF(filename: string, doc: jsPDF): void {
  doc.save(filename);
}
