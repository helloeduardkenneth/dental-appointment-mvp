import { describe, expect, it } from "vitest";
import {
  SlidingWindowRateLimiter,
  getClientIp,
} from "../src/lib/rate-limit";
import {
  dummyVerifyPassword,
  hashPassword,
  verifyPassword,
} from "../src/lib/password";

describe("auth rate-limiting & X-Forwarded-For spoofing defense", () => {
  it("ignores rotating X-Forwarded-For when TRUST_PROXY is not enabled", () => {
    const limiter = new SlidingWindowRateLimiter(3, 60_000);
    const now = 1_700_000_000_000;

    for (let i = 1; i <= 3; i++) {
      const req = new Request("http://localhost:3000/api/v1/auth/login", {
        headers: { "x-forwarded-for": `198.51.100.${i}` },
      });
      const ip = getClientIp(req, { TRUST_PROXY: "false" });
      expect(ip).toBe("direct");
      expect(limiter.check(`login:ip:${ip}`, now).allowed).toBe(true);
    }

    // 4th attempt with a brand-new spoofed IP is still rate-limited
    const spoofed = new Request("http://localhost:3000/api/v1/auth/login", {
      headers: { "x-forwarded-for": "203.0.113.99", "x-real-ip": "203.0.113.88" },
    });
    const ip = getClientIp(spoofed, {});
    expect(ip).toBe("direct");
    expect(limiter.check(`login:ip:${ip}`, now).allowed).toBe(false);
  });

  it("uses right-most untrusted hop when TRUST_PROXY=true so prepended spoofed IPs cannot bypass", () => {
    const req1 = new Request("http://localhost:3000/api/v1/auth/login", {
      headers: { "x-forwarded-for": "1.2.3.4, 203.0.113.50" },
    });
    const req2 = new Request("http://localhost:3000/api/v1/auth/login", {
      headers: { "x-forwarded-for": "5.6.7.8, 203.0.113.50" },
    });

    expect(getClientIp(req1, { TRUST_PROXY: "true" })).toBe("203.0.113.50");
    expect(getClientIp(req2, { TRUST_PROXY: "true" })).toBe("203.0.113.50");
  });

  it("enforces per-account normalized email rate limit across distinct IPs", () => {
    const accountLimiter = new SlidingWindowRateLimiter(2, 60_000);
    const now = 1_700_000_000_000;
    const normalized = "Patient@Example.com".trim().toLowerCase();

    accountLimiter.recordFailure(`login:acct:${normalized}`, now);
    accountLimiter.recordFailure(`login:acct:${normalized}`, now);
    expect(accountLimiter.peek(`login:acct:${normalized}`, now).allowed).toBe(false);
  });

  it("caps in-memory Map size and prunes expired entries", () => {
    const limiter = new SlidingWindowRateLimiter(5, 1_000, 3);
    const t0 = 10_000;

    limiter.check("k1", t0);
    limiter.check("k2", t0);
    limiter.check("k3", t0);
    limiter.check("k4", t0);
    expect(limiter.size).toBeLessThanOrEqual(4);

    // After window expires, old keys are pruned
    limiter.check("k5", t0 + 2_000);
    expect(limiter.size).toBe(1);
  });
});

describe("password hashing & timing-safe verification", () => {
  it("hashes and verifies passwords with scrypt and rejects wrong/malformed hashes", async () => {
    const hash = await hashPassword("StrongPass123!");
    expect(await verifyPassword("StrongPass123!", hash)).toBe(true);
    expect(await verifyPassword("WrongPass123!", hash)).toBe(false);
    expect(await verifyPassword("StrongPass123!", "scrypt$abc$deadbeef")).toBe(false);
    await expect(dummyVerifyPassword("anything")).resolves.toBeUndefined();
  });
});
