import { beforeEach, describe, expect, it } from "vitest";

import { checkRateLimit, resetRateLimits } from "@/lib/ai/rate-limit";

describe("checkRateLimit", () => {
  beforeEach(() => {
    resetRateLimits();
  });

  it("allows requests under the limit", () => {
    const now = 1_000_000;
    expect(checkRateLimit("ip", 3, 60_000, now).allowed).toBe(true);
    expect(checkRateLimit("ip", 3, 60_000, now + 1).allowed).toBe(true);
    expect(checkRateLimit("ip", 3, 60_000, now + 2).allowed).toBe(true);
  });

  it("blocks when the window is full and reports retry time", () => {
    const now = 1_000_000;
    checkRateLimit("ip", 2, 60_000, now);
    checkRateLimit("ip", 2, 60_000, now + 1_000);
    const blocked = checkRateLimit("ip", 2, 60_000, now + 2_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
  });

  it("frees up after the window passes", () => {
    const now = 1_000_000;
    checkRateLimit("ip", 1, 60_000, now);
    expect(checkRateLimit("ip", 1, 60_000, now + 30_000).allowed).toBe(false);
    expect(checkRateLimit("ip", 1, 60_000, now + 61_000).allowed).toBe(true);
  });

  it("keeps separate buckets per key", () => {
    const now = 1_000_000;
    checkRateLimit("a", 1, 60_000, now);
    expect(checkRateLimit("a", 1, 60_000, now).allowed).toBe(false);
    expect(checkRateLimit("b", 1, 60_000, now).allowed).toBe(true);
  });
});
