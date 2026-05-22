import { describe, it, expect, vi, beforeEach } from "vitest";

// Mocks must be hoisted before importing the repository
const mockGetDocs = vi.fn();
const mockQuery = vi.fn((..._args: unknown[]) => ({}));
const mockCollection = vi.fn((..._args: unknown[]) => ({}));
const mockWhere = vi.fn((..._args: unknown[]) => ({}));

vi.mock("@/lib/firebase", () => ({
  db: {},
}));

vi.mock("firebase/firestore", () => ({
  collection: (...args: unknown[]) => mockCollection(...args),
  getDocs: (...args: unknown[]) => mockGetDocs(...args),
  query: (...args: unknown[]) => mockQuery(...args),
  where: (...args: unknown[]) => mockWhere(...args),
}));

import { analyticsRepository } from "@/repositories/analytics.repository";

/** Build a fake Firestore snapshot from a list of docs. */
function snapshotFrom(docs: Array<{ id: string; data: Record<string, unknown> }>) {
  return {
    empty: docs.length === 0,
    forEach(cb: (doc: { id: string; data: () => Record<string, unknown> }) => void) {
      docs.forEach((d) => cb({ id: d.id, data: () => d.data }));
    },
  };
}

/** Convenience: a stub Firestore Timestamp with toDate(). */
function ts(date: Date) {
  return { toDate: () => date };
}

describe("analyticsRepository.getContributionRecords", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns an empty array when the snapshot is empty — boundary: 0 docs", async () => {
    mockGetDocs.mockResolvedValueOnce(snapshotFrom([]));

    const result = await analyticsRepository.getContributionRecords("group-1");

    expect(result).toEqual([]);
  });

  it("queries the contributions collection filtered by groupId", async () => {
    mockGetDocs.mockResolvedValueOnce(snapshotFrom([]));

    await analyticsRepository.getContributionRecords("group-42");

    expect(mockCollection).toHaveBeenCalledWith(expect.anything(), "contributions");
    expect(mockWhere).toHaveBeenCalledWith("groupId", "==", "group-42");
  });

  it("maps a single CONFIRMED contribution into one record with confirmed=1", async () => {
    mockGetDocs.mockResolvedValueOnce(
      snapshotFrom([
        {
          id: "c1",
          data: {
            memberId: "u1",
            memberName: "Alice",
            dueDate: ts(new Date("2026-03-15")),
            status: "CONFIRMED",
          },
        },
      ])
    );

    const result = await analyticsRepository.getContributionRecords("g1");

    expect(result).toEqual([
      {
        memberId: "u1",
        memberName: "Alice",
        period: "2026-03",
        expected: 1,
        confirmed: 1,
      },
    ]);
  });

  it("counts PENDING contributions as expected but not confirmed", async () => {
    mockGetDocs.mockResolvedValueOnce(
      snapshotFrom([
        {
          id: "c1",
          data: {
            memberId: "u1",
            memberName: "Alice",
            dueDate: ts(new Date("2026-03-15")),
            status: "PENDING",
          },
        },
      ])
    );

    const result = await analyticsRepository.getContributionRecords("g1");

    expect(result[0].expected).toBe(1);
    expect(result[0].confirmed).toBe(0);
  });

  it("aggregates multiple contributions for the same member and period", async () => {
    mockGetDocs.mockResolvedValueOnce(
      snapshotFrom([
        {
          id: "c1",
          data: {
            memberId: "u1",
            memberName: "Alice",
            dueDate: ts(new Date("2026-03-01")),
            status: "CONFIRMED",
          },
        },
        {
          id: "c2",
          data: {
            memberId: "u1",
            memberName: "Alice",
            dueDate: ts(new Date("2026-03-20")),
            status: "PENDING",
          },
        },
      ])
    );

    const result = await analyticsRepository.getContributionRecords("g1");

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      memberId: "u1",
      period: "2026-03",
      expected: 2,
      confirmed: 1,
    });
  });

  it("creates separate entries for the same member across different periods", async () => {
    mockGetDocs.mockResolvedValueOnce(
      snapshotFrom([
        {
          id: "c1",
          data: {
            memberId: "u1",
            memberName: "Alice",
            dueDate: ts(new Date("2026-03-15")),
            status: "CONFIRMED",
          },
        },
        {
          id: "c2",
          data: {
            memberId: "u1",
            memberName: "Alice",
            dueDate: ts(new Date("2026-04-15")),
            status: "CONFIRMED",
          },
        },
      ])
    );

    const result = await analyticsRepository.getContributionRecords("g1");

    expect(result).toHaveLength(2);
    const periods = result.map((r) => r.period).sort();
    expect(periods).toEqual(["2026-03", "2026-04"]);
  });

  it("creates separate entries for different members in the same period", async () => {
    mockGetDocs.mockResolvedValueOnce(
      snapshotFrom([
        {
          id: "c1",
          data: {
            memberId: "u1",
            memberName: "Alice",
            dueDate: ts(new Date("2026-03-15")),
            status: "CONFIRMED",
          },
        },
        {
          id: "c2",
          data: {
            memberId: "u2",
            memberName: "Bob",
            dueDate: ts(new Date("2026-03-20")),
            status: "PENDING",
          },
        },
      ])
    );

    const result = await analyticsRepository.getContributionRecords("g1");

    expect(result).toHaveLength(2);
    const ids = result.map((r) => r.memberId).sort();
    expect(ids).toEqual(["u1", "u2"]);
  });

  it("formats the period as YYYY-MM with zero-padded month", async () => {
    mockGetDocs.mockResolvedValueOnce(
      snapshotFrom([
        {
          id: "c1",
          data: {
            memberId: "u1",
            memberName: "Alice",
            dueDate: ts(new Date("2026-01-05")),
            status: "CONFIRMED",
          },
        },
      ])
    );

    const result = await analyticsRepository.getContributionRecords("g1");

    expect(result[0].period).toBe("2026-01");
  });

  it("falls back to doc.id when memberId is missing", async () => {
    mockGetDocs.mockResolvedValueOnce(
      snapshotFrom([
        {
          id: "fallback-id",
          data: {
            memberName: "Alice",
            dueDate: ts(new Date("2026-03-15")),
            status: "CONFIRMED",
          },
        },
      ])
    );

    const result = await analyticsRepository.getContributionRecords("g1");

    expect(result[0].memberId).toBe("fallback-id");
  });

  it("falls back to 'Unknown' when memberName is missing", async () => {
    mockGetDocs.mockResolvedValueOnce(
      snapshotFrom([
        {
          id: "c1",
          data: {
            memberId: "u1",
            dueDate: ts(new Date("2026-03-15")),
            status: "CONFIRMED",
          },
        },
      ])
    );

    const result = await analyticsRepository.getContributionRecords("g1");

    expect(result[0].memberName).toBe("Unknown");
  });

  it("defaults status to PENDING (expected counted, confirmed not) when missing", async () => {
    mockGetDocs.mockResolvedValueOnce(
      snapshotFrom([
        {
          id: "c1",
          data: {
            memberId: "u1",
            memberName: "Alice",
            dueDate: ts(new Date("2026-03-15")),
          },
        },
      ])
    );

    const result = await analyticsRepository.getContributionRecords("g1");

    expect(result[0].expected).toBe(1);
    expect(result[0].confirmed).toBe(0);
  });

  it("falls back to timestamp.seconds when dueDate is missing", async () => {
    const seconds = Math.floor(new Date("2026-05-10").getTime() / 1000);

    mockGetDocs.mockResolvedValueOnce(
      snapshotFrom([
        {
          id: "c1",
          data: {
            memberId: "u1",
            memberName: "Alice",
            timestamp: { seconds },
            status: "CONFIRMED",
          },
        },
      ])
    );

    const result = await analyticsRepository.getContributionRecords("g1");

    expect(result[0].period).toBe("2026-05");
  });

  it("does not count MISSED status as confirmed", async () => {
    mockGetDocs.mockResolvedValueOnce(
      snapshotFrom([
        {
          id: "c1",
          data: {
            memberId: "u1",
            memberName: "Alice",
            dueDate: ts(new Date("2026-03-15")),
            status: "MISSED",
          },
        },
      ])
    );

    const result = await analyticsRepository.getContributionRecords("g1");

    expect(result[0].expected).toBe(1);
    expect(result[0].confirmed).toBe(0);
  });
});
