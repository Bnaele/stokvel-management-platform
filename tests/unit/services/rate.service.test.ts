import { describe, it, expect, vi, beforeEach } from "vitest";

const mockFetchSarbRates = vi.fn();
const mockSave = vi.fn();
const mockFindLatest = vi.fn();
const mockFindHistory = vi.fn();

vi.mock("@/lib/sarb-client", () => ({
  fetchSarbRates: (...args: unknown[]) => mockFetchSarbRates(...args),
}));

vi.mock("@/repositories/rate.repository", () => ({
  rateRepository: {
    save: (...args: unknown[]) => mockSave(...args),
    findLatest: (...args: unknown[]) => mockFindLatest(...args),
    findHistory: (...args: unknown[]) => mockFindHistory(...args),
  },
}));

/**
 * The service holds module-level cache state. Use resetModules + dynamic
 * import inside each test so we get a fresh cache per case.
 */
async function freshService() {
  vi.resetModules();
  const mod = await import("@/services/rate.service");
  return mod.rateService;
}

describe("RateService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFindLatest.mockResolvedValue(null);
    mockSave.mockResolvedValue(undefined);
    mockFindHistory.mockResolvedValue([]);
  });

  // ── getCurrentRates ───────────────────────────────────────────────────────

  describe("getCurrentRates", () => {
    it("fetches fresh rates from the API when no cache or DB record exists", async () => {
      const fresh = { repo: 8.25, prime: 11.75, updatedAt: new Date() };
      mockFetchSarbRates.mockResolvedValueOnce(fresh);

      const service = await freshService();
      const result = await service.getCurrentRates();

      expect(mockFetchSarbRates).toHaveBeenCalledOnce();
      expect(result).toEqual(fresh);
    });

    it("saves fresh API rates to the repository with the api-ninjas source", async () => {
      const fresh = { repo: 8.25, prime: 11.75, updatedAt: new Date() };
      mockFetchSarbRates.mockResolvedValueOnce(fresh);

      const service = await freshService();
      await service.getCurrentRates();

      expect(mockSave).toHaveBeenCalledWith({
        repo: 8.25,
        prime: 11.75,
        source: "api-ninjas",
      });
    });

    it("returns the in-memory cached value on the second call without re-fetching", async () => {
      const fresh = { repo: 8.25, prime: 11.75, updatedAt: new Date() };
      mockFetchSarbRates.mockResolvedValueOnce(fresh);

      const service = await freshService();
      await service.getCurrentRates();
      const second = await service.getCurrentRates();

      expect(mockFetchSarbRates).toHaveBeenCalledOnce();
      expect(second).toEqual(fresh);
    });

    it("uses the stored DB record when it is recent (within 1 hour)", async () => {
      const recent = new Date(Date.now() - 10 * 60 * 1000); // 10 min ago
      mockFindLatest.mockResolvedValueOnce({
        repoRate: 7.5,
        primeRate: 11.0,
        fetchedAt: recent,
      });

      const service = await freshService();
      const result = await service.getCurrentRates();

      expect(mockFetchSarbRates).not.toHaveBeenCalled();
      expect(result.repo).toBe(7.5);
      expect(result.prime).toBe(11.0);
      expect(result.updatedAt).toEqual(recent);
    });

    it("fetches fresh rates when the stored DB record is stale (older than 1 hour)", async () => {
      const stale = new Date(Date.now() - 2 * 60 * 60 * 1000); // 2 hours ago
      mockFindLatest.mockResolvedValueOnce({
        repoRate: 7.5,
        primeRate: 11.0,
        fetchedAt: stale,
      });

      const fresh = { repo: 8.25, prime: 11.75, updatedAt: new Date() };
      mockFetchSarbRates.mockResolvedValueOnce(fresh);

      const service = await freshService();
      const result = await service.getCurrentRates();

      expect(mockFetchSarbRates).toHaveBeenCalledOnce();
      expect(result).toEqual(fresh);
    });

    it("propagates errors from the SARB client when the API fails", async () => {
      mockFetchSarbRates.mockRejectedValueOnce(new Error("network down"));

      const service = await freshService();
      await expect(service.getCurrentRates()).rejects.toThrow("network down");
    });
  });

  // ── getRateHistory ────────────────────────────────────────────────────────

  describe("getRateHistory", () => {
    it("delegates to rateRepository.findHistory with the default of 30 days", async () => {
      mockFindHistory.mockResolvedValueOnce([]);

      const service = await freshService();
      await service.getRateHistory();

      expect(mockFindHistory).toHaveBeenCalledWith(30);
    });

    it("passes a custom day count through to the repository", async () => {
      mockFindHistory.mockResolvedValueOnce([]);

      const service = await freshService();
      await service.getRateHistory(7);

      expect(mockFindHistory).toHaveBeenCalledWith(7);
    });

    it("returns whatever the repository returns", async () => {
      const history = [{ repoRate: 8.25, primeRate: 11.75, fetchedAt: new Date() }];
      mockFindHistory.mockResolvedValueOnce(history);

      const service = await freshService();
      const result = await service.getRateHistory();

      expect(result).toBe(history);
    });
  });

  // ── refreshRates ──────────────────────────────────────────────────────────

  describe("refreshRates", () => {
    it("always fetches fresh rates, ignoring any in-memory cache", async () => {
      const fresh1 = { repo: 8.25, prime: 11.75, updatedAt: new Date() };
      const fresh2 = { repo: 8.5, prime: 12.0, updatedAt: new Date() };
      mockFetchSarbRates
        .mockResolvedValueOnce(fresh1)
        .mockResolvedValueOnce(fresh2);

      const service = await freshService();
      await service.getCurrentRates(); // populates cache
      const result = await service.refreshRates();

      expect(mockFetchSarbRates).toHaveBeenCalledTimes(2);
      expect(result).toEqual(fresh2);
    });

    it("saves the refreshed rates with the api-ninjas-manual source", async () => {
      const fresh = { repo: 8.25, prime: 11.75, updatedAt: new Date() };
      mockFetchSarbRates.mockResolvedValueOnce(fresh);

      const service = await freshService();
      await service.refreshRates();

      expect(mockSave).toHaveBeenCalledWith({
        repo: 8.25,
        prime: 11.75,
        source: "api-ninjas-manual",
      });
    });

    it("updates the in-memory cache so the next getCurrentRates uses it", async () => {
      const refreshed = { repo: 9.0, prime: 12.5, updatedAt: new Date() };
      mockFetchSarbRates.mockResolvedValueOnce(refreshed);

      const service = await freshService();
      await service.refreshRates();
      const next = await service.getCurrentRates();

      expect(mockFetchSarbRates).toHaveBeenCalledOnce();
      expect(next).toEqual(refreshed);
    });

    it("propagates errors from the SARB client", async () => {
      mockFetchSarbRates.mockRejectedValueOnce(new Error("api error"));

      const service = await freshService();
      await expect(service.refreshRates()).rejects.toThrow("api error");
    });
  });
});
