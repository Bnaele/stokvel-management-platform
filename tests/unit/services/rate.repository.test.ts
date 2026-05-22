import { describe, it, expect, beforeEach } from "vitest";
import { rateRepository } from "@/repositories/rate.repository";

describe("rateRepository", () => {
  beforeEach(async () => {
    // Reset in-memory store to a known baseline before each test
    await rateRepository.save({ repo: 0, prime: 0 });
  });

  // ── save ──────────────────────────────────────────────────────────────────

  describe("save", () => {
    it("returns a record with the supplied repo and prime rates", async () => {
      const record = await rateRepository.save({ repo: 8.25, prime: 11.75 });

      expect(record.repoRate).toBe(8.25);
      expect(record.primeRate).toBe(11.75);
    });

    it("stamps fetchedAt with a Date", async () => {
      const record = await rateRepository.save({ repo: 8.25, prime: 11.75 });

      expect(record.fetchedAt).toBeInstanceOf(Date);
    });

    it("accepts zero rates — boundary: 0", async () => {
      const record = await rateRepository.save({ repo: 0, prime: 0 });

      expect(record.repoRate).toBe(0);
      expect(record.primeRate).toBe(0);
    });

    it("overwrites the previous record on subsequent saves", async () => {
      await rateRepository.save({ repo: 7.0, prime: 10.5 });
      await rateRepository.save({ repo: 8.25, prime: 11.75 });

      const latest = await rateRepository.findLatest();
      expect(latest?.repoRate).toBe(8.25);
      expect(latest?.primeRate).toBe(11.75);
    });

    it("ignores the optional source field without throwing", async () => {
      await expect(
        rateRepository.save({ repo: 8.25, prime: 11.75, source: "SARB" })
      ).resolves.toBeTruthy();
    });
  });

  // ── findLatest ────────────────────────────────────────────────────────────

  describe("findLatest", () => {
    it("returns the most recently saved record", async () => {
      await rateRepository.save({ repo: 8.25, prime: 11.75 });

      const latest = await rateRepository.findLatest();

      expect(latest).not.toBeNull();
      expect(latest?.repoRate).toBe(8.25);
      expect(latest?.primeRate).toBe(11.75);
    });

    it("returns an object with repoRate, primeRate, and fetchedAt", async () => {
      await rateRepository.save({ repo: 8.25, prime: 11.75 });

      const latest = await rateRepository.findLatest();

      expect(latest).toHaveProperty("repoRate");
      expect(latest).toHaveProperty("primeRate");
      expect(latest).toHaveProperty("fetchedAt");
    });
  });

  // ── findHistory ───────────────────────────────────────────────────────────

  describe("findHistory", () => {
    it("returns an array containing the stored record", async () => {
      await rateRepository.save({ repo: 8.25, prime: 11.75 });

      const history = await rateRepository.findHistory();

      expect(Array.isArray(history)).toBe(true);
      expect(history.length).toBe(1);
      expect(history[0].repoRate).toBe(8.25);
    });

    it("respects a custom limit argument without throwing", async () => {
      await rateRepository.save({ repo: 8.25, prime: 11.75 });

      await expect(rateRepository.findHistory(5)).resolves.toBeInstanceOf(Array);
    });

    it("returns an array even when no real history is tracked", async () => {
      const history = await rateRepository.findHistory();
      expect(Array.isArray(history)).toBe(true);
    });
  });
});
