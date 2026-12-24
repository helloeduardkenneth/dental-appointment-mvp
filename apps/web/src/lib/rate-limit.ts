export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAtMs: number;
}

export interface RateLimiter {
  check(key: string, nowMs?: number): RateLimitResult;
}

export class SlidingWindowRateLimiter implements RateLimiter {
  private readonly hits = new Map<string, number[]>();
  private lastCleanupMs = 0;

  constructor(
    private readonly maxRequests: number,
    private readonly windowMs: number,
    private readonly maxKeys: number = 10_000
  ) {}

  private prune(nowMs: number): void {
    const windowStart = nowMs - this.windowMs;
    for (const [k, timestamps] of this.hits.entries()) {
      const recent = timestamps.filter((ts) => ts > windowStart);
      if (recent.length === 0) {
        this.hits.delete(k);
      } else {
        this.hits.set(k, recent);
      }
    }

    // Enforce hard cap by evicting oldest keys (Map preserves insertion order)
    while (this.hits.size > this.maxKeys) {
      const oldestKey = this.hits.keys().next().value;
      if (oldestKey === undefined) break;
      this.hits.delete(oldestKey);
    }
    this.lastCleanupMs = nowMs;
  }

  check(key: string, nowMs: number = Date.now()): RateLimitResult {
    if (
      nowMs - this.lastCleanupMs >= this.windowMs ||
      this.hits.size >= this.maxKeys
    ) {
      this.prune(nowMs);
    }

    const windowStart = nowMs - this.windowMs;
    const existing = this.hits.get(key) ?? [];
    const recent = existing.filter((ts) => ts > windowStart);

    if (recent.length >= this.maxRequests) {
      const oldest = recent[0] ?? nowMs;
      this.hits.set(key, recent);
      return {
        allowed: false,
        remaining: 0,
        resetAtMs: oldest + this.windowMs,
      };
    }

    recent.push(nowMs);
    // Re-insert so recently active key moves to tail for LRU-style eviction
    this.hits.delete(key);
    this.hits.set(key, recent);

    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - recent.length),
      resetAtMs: nowMs + this.windowMs,
    };
  }

  /**
   * Checks whether a key is currently limited WITHOUT recording an attempt.
   * Used by the per-account login limiter so successful logins never count.
   */
  peek(key: string, nowMs: number = Date.now()): RateLimitResult {
    const windowStart = nowMs - this.windowMs;
    const recent = (this.hits.get(key) ?? []).filter((ts) => ts > windowStart);
    if (recent.length >= this.maxRequests) {
      const oldest = recent[0] ?? nowMs;
      return { allowed: false, remaining: 0, resetAtMs: oldest + this.windowMs };
    }
    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - recent.length),
      resetAtMs: nowMs + this.windowMs,
    };
  }

  /** Records one failed attempt for a key (e.g., failed password check). */
  recordFailure(key: string, nowMs: number = Date.now()): RateLimitResult {
    return this.check(key, nowMs);
  }

  /** Clears recorded attempts for a single key (e.g., on successful login). */
  resetKey(key: string): void {
    this.hits.delete(key);
  }

  get size(): number {
    return this.hits.size;
  }

  reset(): void {
    this.hits.clear();
    this.lastCleanupMs = 0;
  }
}

export const authRateLimiter = new SlidingWindowRateLimiter(10, 60_000);
export const loginAccountRateLimiter = new SlidingWindowRateLimiter(10, 60_000);
export const bookingRateLimiter = new SlidingWindowRateLimiter(20, 60_000);

/**
 * Resolves the client IP safely:
 * - Only trusts X-Forwarded-For when TRUST_PROXY=true (app is behind a trusted reverse proxy).
 * - When TRUST_PROXY=true, takes the hop added by the trusted proxy: the entry
 *   TRUST_PROXY_HOPS (default 1) positions from the right, so client-prepended
 *   spoofed IPs in X-Forwarded-For cannot bypass rate limits.
 * - X-Real-IP is never trusted (it is client-controllable unless the proxy overwrites it).
 * - When TRUST_PROXY is not enabled, all forwarded headers are ignored and requests
 *   share the "direct" bucket.
 */
export function getClientIp(
  request: Request,
  env: Record<string, string | undefined> = process.env
): string {
  if (env.TRUST_PROXY !== "true") {
    return "direct";
  }

  const forwarded = request.headers.get("x-forwarded-for");
  if (!forwarded) {
    return "direct";
  }

  const hops = forwarded
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  if (hops.length === 0) {
    return "direct";
  }

  const parsedHops = Number.parseInt(env.TRUST_PROXY_HOPS ?? "1", 10);
  const trustedHops = Number.isFinite(parsedHops) && parsedHops >= 1 ? parsedHops : 1;
  const idx = Math.max(0, hops.length - trustedHops);
  return hops[idx] ?? "direct";
}
