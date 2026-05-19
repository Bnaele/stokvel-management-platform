import { describe, it, expect, vi, beforeEach } from "vitest";

const mockCollection = vi.fn((..._args: unknown[]) => ({ __kind: "collection" }));
const mockQuery = vi.fn((..._args: unknown[]) => ({ __kind: "query" }));
const mockOrderBy = vi.fn((..._args: unknown[]) => ({ __kind: "orderBy" }));
const mockOnSnapshot = vi.fn();
const mockDoc = vi.fn((..._args: unknown[]) => ({ __kind: "doc" }));
const mockUpdateDoc = vi.fn();

vi.mock("@/lib/firebase", () => ({
  db: { __kind: "db" },
}));

vi.mock("firebase/firestore", () => ({
  collection: (...args: unknown[]) => mockCollection(...args),
  query: (...args: unknown[]) => mockQuery(...args),
  orderBy: (...args: unknown[]) => mockOrderBy(...args),
  onSnapshot: (...args: unknown[]) => mockOnSnapshot(...args),
  doc: (...args: unknown[]) => mockDoc(...args),
  updateDoc: (...args: unknown[]) => mockUpdateDoc(...args),
}));

import {
  subscribeToPayouts,
  updatePayoutPosition,
  type PayoutMember,
} from "@/services/payout.service";

/** Build a fake Firestore query snapshot from a list of docs. */
function snapshotFrom(docs: Array<{ id: string; data: Record<string, unknown> }>) {
  return {
    docs: docs.map((d) => ({ id: d.id, data: () => d.data })),
  };
}

describe("subscribeToPayouts", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUpdateDoc.mockResolvedValue(undefined);
    mockOnSnapshot.mockReturnValue(() => {});
  });

  it("targets the payout_schedule subcollection of the supplied group", () => {
    subscribeToPayouts("group-42", () => {});

    expect(mockCollection).toHaveBeenCalledWith(
      expect.anything(),
      "groups",
      "group-42",
      "payout_schedule"
    );
  });

  it("orders the query by position ascending", () => {
    subscribeToPayouts("g1", () => {});

    expect(mockOrderBy).toHaveBeenCalledWith("position", "asc");
  });

  it("returns the unsubscribe function from onSnapshot", () => {
    const unsubscribe = vi.fn();
    mockOnSnapshot.mockReturnValueOnce(unsubscribe);

    const result = subscribeToPayouts("g1", () => {});

    expect(result).toBe(unsubscribe);
  });

  it("invokes the callback with mapped payout members when the snapshot fires", () => {
    const callback = vi.fn();
    mockOnSnapshot.mockImplementationOnce((_q: unknown, handler: (s: unknown) => void) => {
      handler(
        snapshotFrom([
          {
            id: "m1",
            data: { name: "Alice", position: 1, expectedDate: "2026-03-01", amount: 500 },
          },
          {
            id: "m2",
            data: { name: "Bob", position: 2, expectedDate: "2026-04-01", amount: 500 },
          },
        ])
      );
      return () => {};
    });

    subscribeToPayouts("g1", callback);

    const payouts: PayoutMember[] = callback.mock.calls[0][0];
    expect(payouts).toEqual([
      { id: "m1", name: "Alice", position: 1, expectedDate: "2026-03-01", amount: 500 },
      { id: "m2", name: "Bob", position: 2, expectedDate: "2026-04-01", amount: 500 },
    ]);
  });

  it("invokes the callback with an empty array when the snapshot has no docs — boundary: 0", () => {
    const callback = vi.fn();
    mockOnSnapshot.mockImplementationOnce((_q: unknown, handler: (s: unknown) => void) => {
      handler(snapshotFrom([]));
      return () => {};
    });

    subscribeToPayouts("g1", callback);

    expect(callback).toHaveBeenCalledWith([]);
  });

  it("uses each doc's id rather than a name field", () => {
    const callback = vi.fn();
    mockOnSnapshot.mockImplementationOnce((_q: unknown, handler: (s: unknown) => void) => {
      handler(
        snapshotFrom([
          { id: "doc-id-xyz", data: { name: "Alice", position: 1, expectedDate: "2026-03-01", amount: 500 } },
        ])
      );
      return () => {};
    });

    subscribeToPayouts("g1", callback);

    expect(callback.mock.calls[0][0][0].id).toBe("doc-id-xyz");
  });
});

describe("updatePayoutPosition", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUpdateDoc.mockResolvedValue(undefined);
  });

  it("targets the correct member document inside payout_schedule", async () => {
    await updatePayoutPosition("group-42", "member-7", 3);

    expect(mockDoc).toHaveBeenCalledWith(
      expect.anything(),
      "groups",
      "group-42",
      "payout_schedule",
      "member-7"
    );
  });

  it("updates only the position field", async () => {
    await updatePayoutPosition("g1", "m1", 5);

    expect(mockUpdateDoc).toHaveBeenCalledWith(expect.anything(), { position: 5 });
  });

  it("accepts position 1 — boundary: first slot", async () => {
    await updatePayoutPosition("g1", "m1", 1);

    expect(mockUpdateDoc).toHaveBeenCalledWith(expect.anything(), { position: 1 });
  });

  it("propagates errors from updateDoc", async () => {
    mockUpdateDoc.mockRejectedValueOnce(new Error("permission denied"));

    await expect(updatePayoutPosition("g1", "m1", 2)).rejects.toThrow("permission denied");
  });

  it("resolves successfully when the update succeeds", async () => {
    await expect(updatePayoutPosition("g1", "m1", 2)).resolves.toBeUndefined();
  });
});
