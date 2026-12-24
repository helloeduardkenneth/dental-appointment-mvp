import { describe, expect, it } from "vitest";
import { SlidingWindowRateLimiter, getClientIp } from "../src/lib/rate-limit";
import { assertSameOrigin } from "../src/lib/auth";
import { getSafeNextPath } from "../src/lib/safe-next";
import { ClinicDateSchema } from "@dental/contracts";

const NOW = 1_700_000_000_000;

describe("M-2: per-account login limiter counts only failed attempts", () => {
  it("peek does not record attempts", () => {
    const limiter = new SlidingWindowRateLimiter(2, 60_000);
    for (let i = 0; i < 10; i++) {
      expect(limiter.peek("login:acct:a@example.com", NOW).allowed).toBe(true);
    }
    expect(limiter.size).toBe(0);
  });

  it("locks the account after max failed attempts within the window", () => {
    const limiter = new SlidingWindowRateLimiter(3, 60_000);
    const key = "login:acct:victim@example.com";
    limiter.recordFailure(key, NOW);
    limiter.recordFailure(key, NOW);
    expect(limiter.peek(key, NOW).allowed).toBe(true);
    limiter.recordFailure(key, NOW);
    expect(limiter.peek(key, NOW).allowed).toBe(false);
    // Window expiry unlocks
    expect(limiter.peek(key, NOW + 60_001).allowed).toBe(true);
  });

  it("resets the account counter on successful login", () => {
    const limiter = new SlidingWindowRateLimiter(3, 60_000);
    const key = "login:acct:user@example.com";
    limiter.recordFailure(key, NOW);
    limiter.recordFailure(key, NOW);
    limiter.resetKey(key);
    expect(limiter.peek(key, NOW).remaining).toBe(3);
    limiter.recordFailure(key, NOW);
    limiter.recordFailure(key, NOW);
    expect(limiter.peek(key, NOW).allowed).toBe(true);
  });

  it("successful logins never count toward the account limit", () => {
    const limiter = new SlidingWindowRateLimiter(2, 60_000);
    const key = "login:acct:owner@example.com";
    for (let i = 0; i < 20; i++) {
      expect(limiter.peek(key, NOW).allowed).toBe(true);
      limiter.resetKey(key); // successful login
    }
    expect(limiter.size).toBe(0);
  });
});

describe("M-1: proxy header handling", () => {
  it("ignores X-Real-IP even when TRUST_PROXY=true", () => {
    const req = new Request("http://localhost:3000/api/v1/auth/login", {
      headers: { "x-real-ip": "203.0.113.77" },
    });
    expect(getClientIp(req, { TRUST_PROXY: "true" })).toBe("direct");
  });

  it("honors TRUST_PROXY_HOPS from the right of X-Forwarded-For", () => {
    const req = new Request("http://localhost:3000/api/v1/auth/login", {
      headers: { "x-forwarded-for": "9.9.9.9, 198.51.100.7, 10.0.0.2" },
    });
    expect(getClientIp(req, { TRUST_PROXY: "true", TRUST_PROXY_HOPS: "2" })).toBe("198.51.100.7");
    expect(getClientIp(req, { TRUST_PROXY: "true" })).toBe("10.0.0.2");
  });

  it("rotating X-Forwarded-For cannot bypass when TRUST_PROXY is unset", () => {
    const limiter = new SlidingWindowRateLimiter(2, 60_000);
    const results: boolean[] = [];
    for (let i = 0; i < 3; i++) {
      const req = new Request("http://localhost:3000/api/v1/auth/login", {
        headers: { "x-forwarded-for": `192.0.2.${i}`, "x-real-ip": `192.0.2.${i + 10}` },
      });
      results.push(limiter.check(`login:ip:${getClientIp(req, {})}`, NOW).allowed);
    }
    expect(results).toEqual([true, true, false]);
  });
});

describe("M-3: assertSameOrigin CSRF checks", () => {
  const url = "http://localhost:3000/api/v1/appointments";
  const mk = (headers: Record<string, string>) =>
    new Request(url, { method: "POST", headers: { host: "localhost:3000", ...headers } });
  const status = (headers: Record<string, string>) => assertSameOrigin(mk(headers))?.status ?? null;

  it("allows a matching Origin", () => {
    expect(status({ origin: "http://localhost:3000" })).toBeNull();
  });

  it("allows a public Origin when Host is the provider address", () => {
    expect(
      status({
        origin: "https://dental-appointments.example",
        host: "provider.internal",
        "sec-fetch-site": "same-origin",
      })
    ).toBeNull();
  });

  it("rejects Origin: null", () => {
    expect(status({ origin: "null" })).toBe(403);
  });

  it("allows Sec-Fetch-Site same-origin even when Origin host differs from Host", () => {
    expect(status({ origin: "https://evil.example", "sec-fetch-site": "same-origin" })).toBeNull();
  });

  it("allows missing Origin with Sec-Fetch-Site same-origin or none", () => {
    expect(status({ "sec-fetch-site": "same-origin" })).toBeNull();
    expect(status({ "sec-fetch-site": "none" })).toBeNull();
  });

  it("rejects missing Origin with Sec-Fetch-Site cross-site and no Referer", () => {
    expect(status({ "sec-fetch-site": "cross-site" })).toBe(403);
  });

  it("rejects a foreign Origin when Sec-Fetch-Site is cross-site", () => {
    expect(status({ origin: "https://evil.example", "sec-fetch-site": "cross-site" })).toBe(403);
  });

  it("rejects missing Origin with a Referer and no Sec-Fetch-Site", () => {
    expect(status({ referer: "http://localhost:3000/book" })).toBe(403);
  });

  it("rejects missing Origin with a foreign Referer", () => {
    expect(status({ referer: "https://evil.example/attack" })).toBe(403);
  });

  it("rejects missing Origin with no fallback headers at all", () => {
    expect(status({})).toBe(403);
  });
});

describe("L-3: getSafeNextPath open-redirect defense", () => {
  const origin = "http://localhost:3000";

  it("accepts same-origin relative paths", () => {
    expect(getSafeNextPath("/appointments", origin)).toBe("/appointments");
    expect(getSafeNextPath("/book?step=2#slot", origin)).toBe("/book?step=2#slot");
  });

  it("rejects absolute, protocol-relative, and backslash targets", () => {
    expect(getSafeNextPath("https://evil.example/", origin)).toBeNull();
    expect(getSafeNextPath("//evil.example", origin)).toBeNull();
    expect(getSafeNextPath("/\\evil.example", origin)).toBeNull();
    expect(getSafeNextPath("\\\\evil.example", origin)).toBeNull();
    expect(getSafeNextPath("/\\/evil.example", origin)).toBeNull();
  });

  it("rejects scheme, whitespace, and empty values", () => {
    expect(getSafeNextPath("javascript:alert(1)", origin)).toBeNull();
    expect(getSafeNextPath("/\t/evil.example", origin)).toBeNull();
    expect(getSafeNextPath("", origin)).toBeNull();
    expect(getSafeNextPath(null, origin)).toBeNull();
  });
});

describe("P2-2: ClinicDateSchema real calendar-date validation", () => {
  it("rejects impossible dates", () => {
    expect(ClinicDateSchema.safeParse("2026-02-30").success).toBe(false);
    expect(ClinicDateSchema.safeParse("2026-13-01").success).toBe(false);
    expect(ClinicDateSchema.safeParse("2026-04-31").success).toBe(false);
    expect(ClinicDateSchema.safeParse("2025-02-29").success).toBe(false);
    expect(ClinicDateSchema.safeParse("2026-00-10").success).toBe(false);
    expect(ClinicDateSchema.safeParse("2026-1-01").success).toBe(false);
  });

  it("accepts real dates including leap days", () => {
    expect(ClinicDateSchema.safeParse("2024-02-29").success).toBe(true);
    expect(ClinicDateSchema.safeParse("2026-12-24").success).toBe(true);
  });
});
