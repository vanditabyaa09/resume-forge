/**
 * In-memory rate limiting for /api/analyze.
 *
 * This works because Folio runs as a single instance on Render, so every
 * request sees the same memory. If the app ever runs on 2+ instances (or on
 * serverless), each instance would keep its own counts: swap the store in
 * createRateLimiter for a shared one such as Redis. Counts reset when the
 * server restarts, which is harmless.
 */

export type RateLimitResult =
  | { ok: true }
  | { ok: false; retryAfterSeconds: number };

export type RateLimiter = {
  /** Would a request for this key be allowed right now? Records nothing. */
  peek(key: string, now?: number): RateLimitResult;
  /** Counts one request for this key. */
  record(key: string, now?: number): void;
  /** Forgets every count. For tests. */
  reset(): void;
};

type Options = {
  /** Most requests allowed per key within the window. */
  limit: number;
  windowMs: number;
  /**
   * Most keys tracked at once, so a flood of different IPs can't grow memory
   * without bound. When full, expired keys are dropped first, then the oldest.
   */
  maxKeys?: number;
};

/** A sliding-window limiter: allows `limit` requests in any `windowMs` span. */
export function createRateLimiter({ limit, windowMs, maxKeys = 10_000 }: Options): RateLimiter {
  // Each key's request times, oldest first. Maps keep insertion order, which
  // makes "drop the oldest key" cheap.
  const hits = new Map<string, number[]>();

  const recentHits = (key: string, now: number): number[] => {
    const times = hits.get(key);
    if (!times) return [];
    const recent = times.filter((t) => now - t < windowMs);
    if (recent.length === 0) hits.delete(key);
    else if (recent.length !== times.length) hits.set(key, recent);
    return recent;
  };

  const makeRoom = (now: number) => {
    if (hits.size < maxKeys) return;
    for (const key of [...hits.keys()]) recentHits(key, now);
    while (hits.size >= maxKeys) {
      const oldest = hits.keys().next().value;
      if (oldest === undefined) break;
      hits.delete(oldest);
    }
  };

  return {
    peek(key, now = Date.now()) {
      const recent = recentHits(key, now);
      if (recent.length < limit) return { ok: true };
      // A slot frees up when the oldest request that still counts expires.
      const freesAt = recent[recent.length - limit] + windowMs;
      return { ok: false, retryAfterSeconds: Math.max(1, Math.ceil((freesAt - now) / 1000)) };
    },

    record(key, now = Date.now()) {
      const recent = recentHits(key, now);
      if (recent.length === 0) makeRoom(now);
      // Re-insert so the Map's order reflects the most recent activity.
      hits.delete(key);
      hits.set(key, [...recent, now]);
    },

    reset() {
      hits.clear();
    },
  };
}

// ---------------------------------------------------------------------------
// Limits for /api/analyze. Tune these here.

/** Per visitor: stops one person from using up the Groq quota. */
export const perVisitorLimiter = createRateLimiter({ limit: 5, windowMs: 10 * 60_000 });

/**
 * Whole site: keeps total traffic near Groq's free-tier limit of 8,000 tokens
 * per minute (one analysis uses roughly 3,000-5,000).
 */
export const siteLimiter = createRateLimiter({ limit: 3, windowMs: 60_000 });

const GLOBAL_KEY = "site";

export type AnalyzeLimitResult =
  | { ok: true }
  | { ok: false; retryAfterSeconds: number; message: string };

/**
 * Checks both limits. With `record: true`, also counts the request, but only
 * if both limits allow it. This all runs synchronously, so two concurrent
 * requests can't both slip into the last free slot.
 */
export function checkAnalyzeLimits(
  ip: string,
  { record = false, now = Date.now() }: { record?: boolean; now?: number } = {},
): AnalyzeLimitResult {
  const visitor = perVisitorLimiter.peek(ip, now);
  if (!visitor.ok) {
    return {
      ...visitor,
      message: `You've run a lot of analyses in a short time. Please try again in ${formatWait(visitor.retryAfterSeconds)}.`,
    };
  }

  const site = siteLimiter.peek(GLOBAL_KEY, now);
  if (!site.ok) {
    return {
      ...site,
      message: `Folio is busy right now. Please try again in ${formatWait(site.retryAfterSeconds)}.`,
    };
  }

  if (record) {
    perVisitorLimiter.record(ip, now);
    siteLimiter.record(GLOBAL_KEY, now);
  }
  return { ok: true };
}

export function formatWait(seconds: number): string {
  if (seconds < 90) return `about ${seconds} second${seconds === 1 ? "" : "s"}`;
  return `about ${Math.ceil(seconds / 60)} minutes`;
}

/**
 * The visitor's IP address. On Render, requests pass through Cloudflare,
 * which sets CF-Connecting-IP and overwrites any value the caller sent, so it
 * can't be faked. X-Forwarded-For is only a fallback for other hosts: its
 * first entry can be set by the caller. Requests with no IP headers (like
 * local development) share one key.
 */
export function getClientIp(headers: Headers): string {
  const cloudflare = headers.get("cf-connecting-ip")?.trim();
  if (cloudflare) return cloudflare;

  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwarded) return forwarded;

  return "unknown";
}
