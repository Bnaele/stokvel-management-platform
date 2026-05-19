import { describe, it, expect } from "vitest";
import { buildReportPDF, PDFColumn } from "@/lib/utils/pdf";
import { isoDate } from "@/lib/utils/download";

interface Row {
  name: string;
  amount: number | null;
  note?: string | null;
}

const columns: PDFColumn<Row>[] = [
  { header: "Name", accessor: (r) => r.name },
  { header: "Amount", accessor: (r) => r.amount },
  { header: "Note", accessor: (r) => r.note },
];

function pdfBytes(doc: ReturnType<typeof buildReportPDF<Row>>): Uint8Array {
  return new Uint8Array(doc.output("arraybuffer") as ArrayBuffer);
}

function pdfString(doc: ReturnType<typeof buildReportPDF<Row>>): string {
  return doc.output() as string;
}

describe("buildReportPDF", () => {
  it("returns a valid PDF whose bytes start with %PDF", () => {
    const doc = buildReportPDF<Row>({
      title: "Test Report",
      columns,
      rows: [{ name: "Alice", amount: 500, note: "ok" }],
    });
    const bytes = pdfBytes(doc);
    const header = String.fromCharCode(...bytes.slice(0, 4));
    expect(header).toBe("%PDF");
  });

  it("includes the title and generated date in the document text (UAT 1, UAT 2)", () => {
    const doc = buildReportPDF<Row>({
      title: "Contribution Compliance Report",
      columns,
      rows: [{ name: "Alice", amount: 500, note: "ok" }],
      generatedAt: new Date("2026-05-16T10:00:00Z"),
    });
    const raw = pdfString(doc);
    expect(raw).toContain("Contribution");
    expect(raw).toContain("Compliance");
    expect(raw).toContain(`Generated ${isoDate(new Date("2026-05-16T10:00:00Z"))}`);
  });

  it("renders the empty message and skips the table when rows is empty (UAT 3)", () => {
    const doc = buildReportPDF<Row>({
      title: "Empty Report",
      columns,
      rows: [],
      emptyMessage: "No data available for this report.",
    });
    const raw = pdfString(doc);
    expect(raw).toContain("Empty");
    expect(raw).toContain("No data available");
    expect(doc.getNumberOfPages()).toBe(1);
  });

  it("uses the default empty message when none is provided", () => {
    const doc = buildReportPDF<Row>({
      title: "Empty Report",
      columns,
      rows: [],
    });
    const raw = pdfString(doc);
    expect(raw).toContain("No data available");
  });

  it("includes data rows when rows is populated", () => {
    const doc = buildReportPDF<Row>({
      title: "Populated Report",
      columns,
      rows: [
        { name: "Alice", amount: 500, note: "ok" },
        { name: "Bob", amount: 1500, note: "vip" },
      ],
    });
    const raw = pdfString(doc);
    expect(raw).toContain("Alice");
    expect(raw).toContain("Bob");
  });

  it("renders null and undefined cells without crashing", () => {
    expect(() =>
      buildReportPDF<Row>({
        title: "Null Cells",
        columns,
        rows: [{ name: "Eve", amount: null, note: undefined }],
      })
    ).not.toThrow();
  });

  it("renders cells containing commas, quotes, and newlines without crashing", () => {
    expect(() =>
      buildReportPDF<Row>({
        title: "Edge Cases",
        columns,
        rows: [
          { name: "Doe, John", amount: 100, note: 'He said "hi"' },
          { name: "Line\nBreak", amount: 200, note: "carriage\rreturn" },
        ],
      })
    ).not.toThrow();
  });

  it("includes the subtitle when provided", () => {
    const doc = buildReportPDF<Row>({
      title: "Past Payouts",
      subtitle: "Group: ABC123",
      columns,
      rows: [{ name: "Alice", amount: 500, note: "ok" }],
    });
    const raw = pdfString(doc);
    expect(raw).toContain("ABC123");
  });
});

describe("PDF filename convention", () => {
  it("produces filenames matching {report}-{groupId}-{YYYY-MM-DD}.pdf", () => {
    const groupId = "abc-123";
    const filename = `past-payouts-${groupId}-${isoDate(new Date("2026-05-16"))}.pdf`;
    expect(filename).toBe("past-payouts-abc-123-2026-05-16.pdf");
    expect(filename).toMatch(/^[a-z-]+-[\w-]+-\d{4}-\d{2}-\d{2}\.pdf$/);
  });
});
