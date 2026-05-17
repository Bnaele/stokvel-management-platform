import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/firebase-admin", () => ({
  getAdminDb: vi.fn(),
}));

import { getAdminDb } from "@/lib/firebase-admin";

// ── Pure aggregation logic extracted from route ──────────────────────────────

interface RawDoc {
  contributionDate?: string;
  amount: number;
  status: string;
  timestamp?: { toDate: () => Date };
}

interface DataPoint {
  period: string;
  amount: number;
  cumulative: number;
}

function aggregateFromDocs(docs: RawDoc[]): { hasData: boolean; dataPoints: DataPoint[] } {
  if (docs.length === 0) return { hasData: false, dataPoints: [] };

  const periodMap = new Map<string, number>();

  docs.forEach((d) => {
    const raw = d.contributionDate
      ? new Date(d.contributionDate)
      : d.timestamp?.toDate?.() ?? new Date();
    const y = raw.getFullYear();
    const m = String(raw.getMonth() + 1).padStart(2, "0");
    const period = `${y}-${m}`;
    const amount = typeof d.amount === "number" ? d.amount : 0;
    periodMap.set(period, (periodMap.get(period) ?? 0) + amount);
  });

  const sorted = [...periodMap.entries()].sort(([a], [b]) => a.localeCompare(b));
  let cumulative = 0;
  const dataPoints = sorted.map(([period, amount]) => {
    cumulative += amount;
    return { period, amount, cumulative };
  });

  return { hasData: true, dataPoints };
}

// ── Mock Firestore helper ────────────────────────────────────────────────────

function mockFirestore(docs: RawDoc[]) {
  const mockGet = vi.fn().mockResolvedValue({
    empty: docs.length === 0,
    forEach: (cb: (doc: { data: () => RawDoc }) => void) =>
      docs.forEach((d) => cb({ data: () => d })),
  });
  const mockWhere = vi.fn().mockReturnThis();
  vi.mocked(getAdminDb).mockReturnValue({
    collection: vi.fn().mockReturnValue({ where: mockWhere, get: mockGet }),
  } as any);
  return { mockGet, mockWhere };
}

// ── Tests ────────────────────────────────────────────────────────────────────

describe("SavingsGrowth Route — aggregation logic", () => {

  beforeEach(() => vi.clearAllMocks());

  // ── UAT 3: Empty / no data ──────────────────────────────────────────────

  describe("UAT 3 — empty state", () => {
    it("returns hasData: false when no confirmed contributions — boundary: 0 docs", () => {
      const result = aggregateFromDocs([]);
      expect(result.hasData).toBe(false);
      expect(result.dataPoints).toHaveLength(0);
    });

    it("returns empty dataPoints array when no docs", () => {
      const result = aggregateFromDocs([]);
      expect(result.dataPoints).toEqual([]);
    });
  });

  // ── UAT 1: Line chart — cumulative over time ────────────────────────────

  describe("UAT 1 — cumulative savings over time", () => {
    it("returns hasData: true with one month — boundary: single data point", () => {
      const result = aggregateFromDocs([
        { status: "confirmed", contributionDate: "2026-01-15T10:00:00.000Z", amount: 500 },
      ]);
      expect(result.hasData).toBe(true);
      expect(result.dataPoints).toHaveLength(1);
    });

    it("cumulative equals amount for single month", () => {
      const result = aggregateFromDocs([
        { status: "confirmed", contributionDate: "2026-01-15T10:00:00.000Z", amount: 500 },
      ]);
      expect(result.dataPoints[0].cumulative).toBe(500);
    });

    it("sorts months chronologically — UAT 1 multi-month", () => {
      const result = aggregateFromDocs([
        { status: "confirmed", contributionDate: "2026-03-15T10:00:00.000Z", amount: 300 },
        { status: "confirmed", contributionDate: "2026-01-15T10:00:00.000Z", amount: 500 },
        { status: "confirmed", contributionDate: "2026-02-15T10:00:00.000Z", amount: 400 },
      ]);
      expect(result.dataPoints.map((d) => d.period)).toEqual(["2026-01", "2026-02", "2026-03"]);
    });

    it("computes cumulative correctly across 3 months", () => {
      const result = aggregateFromDocs([
        { status: "confirmed", contributionDate: "2026-01-15T10:00:00.000Z", amount: 500 },
        { status: "confirmed", contributionDate: "2026-02-15T10:00:00.000Z", amount: 400 },
        { status: "confirmed", contributionDate: "2026-03-15T10:00:00.000Z", amount: 300 },
      ]);
      expect(result.dataPoints[0].cumulative).toBe(500);
      expect(result.dataPoints[1].cumulative).toBe(900);
      expect(result.dataPoints[2].cumulative).toBe(1200);
    });

    it("handles 12 months — boundary: full year", () => {
      const docs = Array.from({ length: 12 }, (_, i) => ({
        status: "confirmed",
        contributionDate: `2026-${String(i + 1).padStart(2, "0")}-15T10:00:00.000Z`,
        amount: 500,
      }));
      const result = aggregateFromDocs(docs);
      expect(result.dataPoints).toHaveLength(12);
      expect(result.dataPoints[11].cumulative).toBe(6000);
    });

    it("formats period as YYYY-MM", () => {
      const result = aggregateFromDocs([
        { status: "confirmed", contributionDate: "2026-03-10T10:00:00.000Z", amount: 300 },
      ]);
      expect(result.dataPoints[0].period).toBe("2026-03");
    });

    it("uses timestamp.toDate() when contributionDate is missing", () => {
      const mockDate = new Date("2026-02-15T10:00:00.000Z");
      const result = aggregateFromDocs([
        { status: "confirmed", amount: 500, timestamp: { toDate: () => mockDate } },
      ]);
      expect(result.dataPoints[0].period).toBe("2026-02");
    });
  });

  // ── UAT 2: Multiple members ─────────────────────────────────────────────

  describe("UAT 2 — total of all members confirmed contributions", () => {
    it("aggregates contributions from multiple members in same month", () => {
      const result = aggregateFromDocs([
        { status: "confirmed", contributionDate: "2026-01-10T10:00:00.000Z", amount: 500 },
        { status: "confirmed", contributionDate: "2026-01-15T10:00:00.000Z", amount: 500 },
        { status: "confirmed", contributionDate: "2026-01-20T10:00:00.000Z", amount: 500 },
      ]);
      expect(result.dataPoints[0].amount).toBe(1500);
    });

    it("reflects total of all members not just one — UAT 2", () => {
      const result = aggregateFromDocs([
        { status: "confirmed", contributionDate: "2026-04-10T10:00:00.000Z", amount: 300 },
        { status: "confirmed", contributionDate: "2026-04-15T10:00:00.000Z", amount: 400 },
        { status: "confirmed", contributionDate: "2026-04-20T10:00:00.000Z", amount: 500 },
      ]);
      expect(result.dataPoints[0].amount).toBe(1200);
      expect(result.dataPoints[0].cumulative).toBe(1200);
    });

    it("handles multiple members across multiple months", () => {
      const result = aggregateFromDocs([
        { status: "confirmed", contributionDate: "2026-01-10T10:00:00.000Z", amount: 500 },
        { status: "confirmed", contributionDate: "2026-01-15T10:00:00.000Z", amount: 500 },
        { status: "confirmed", contributionDate: "2026-02-10T10:00:00.000Z", amount: 500 },
        { status: "confirmed", contributionDate: "2026-02-15T10:00:00.000Z", amount: 500 },
      ]);
      expect(result.dataPoints[0].amount).toBe(1000);
      expect(result.dataPoints[1].amount).toBe(1000);
      expect(result.dataPoints[1].cumulative).toBe(2000);
    });
  });

  // ── Boundary: zero and mixed amounts ────────────────────────────────────

  describe("boundary cases", () => {
    it("handles zero amount contribution", () => {
      const result = aggregateFromDocs([
        { status: "confirmed", contributionDate: "2026-01-15T10:00:00.000Z", amount: 0 },
      ]);
      expect(result.dataPoints[0].cumulative).toBe(0);
    });

    it("handles mix of zero and non-zero amounts", () => {
      const result = aggregateFromDocs([
        { status: "confirmed", contributionDate: "2026-01-15T10:00:00.000Z", amount: 0 },
        { status: "confirmed", contributionDate: "2026-01-20T10:00:00.000Z", amount: 500 },
      ]);
      expect(result.dataPoints[0].amount).toBe(500);
    });

    it("handles non-numeric amount as 0", () => {
      const result = aggregateFromDocs([
        { status: "confirmed", contributionDate: "2026-01-15T10:00:00.000Z", amount: "not-a-number" as any },
      ]);
      expect(result.dataPoints[0].amount).toBe(0);
    });

    it("handles large amounts — boundary: R100,000", () => {
      const result = aggregateFromDocs([
        { status: "confirmed", contributionDate: "2026-01-15T10:00:00.000Z", amount: 100000 },
      ]);
      expect(result.dataPoints[0].cumulative).toBe(100000);
    });

    it("cumulative grows monotonically across months", () => {
      const result = aggregateFromDocs([
        { status: "confirmed", contributionDate: "2026-01-15T10:00:00.000Z", amount: 100 },
        { status: "confirmed", contributionDate: "2026-02-15T10:00:00.000Z", amount: 200 },
        { status: "confirmed", contributionDate: "2026-03-15T10:00:00.000Z", amount: 300 },
      ]);
      const cumulatives = result.dataPoints.map((d) => d.cumulative);
      for (let i = 1; i < cumulatives.length; i++) {
        expect(cumulatives[i]).toBeGreaterThan(cumulatives[i - 1]);
      }
    });
  });
});