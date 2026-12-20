import { beforeEach, describe, expect, it } from "vitest";

import {
  checkAnalyzeLimits,
  createRateLimiter,
  formatWait,
  getClientIp,
  perVisitorLimiter,
  siteLimiter,
} from "@/lib/rate-limit";

const MINUTE = 60_000;

describe("createRateLimiter", () => {
  it("allows requests up to the limit, then blocks", () => {
    const limiter = createRateLimiter({ limit: 3, windowMs: MINUTE });
    for (let i = 0; i < 3; i++) {
      expect(limiter.peek("a", 1000).ok).toBe(true);
      limiter.record("a", 1000);
    }
    expect(limiter.peek("a", 1000).ok).toBe(false);
  });

  it("peek doesn't count as a request", () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: MINUTE });
    limiter.peek("a", 0);
    limiter.peek("a", 0);
    expect(limiter.peek("a", 0).ok).toBe(true);
  });

  it("tracks each key separately", () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: MINUTE });
    limiter.record("a", 0);
    expect(limiter.peek("a", 0).ok).toBe(false);
    expect(limiter.peek("b", 0).ok).toBe(true);
  });

  it("frees a slot when the oldest request leaves the window", () => {
    const limiter = createRateLimiter({ limit: 2, windowMs: MINUTE });
    limiter.record("a", 0);
    limiter.record("a", 20_000);

    expect(limiter.peek("a", MINUTE - 1).ok).toBe(false);
    expect(limiter.peek("a", MINUTE).ok).toBe(true);
    limiter.record("a", MINUTE);
    // The request at 20s still counts until 80s.
    expect(limiter.peek("a", 79_999).ok).toBe(false);
    expect(limiter.peek("a", 80_000).ok).toBe(true);
  });

  it("says how long until the next slot frees up, rounded up", () => {
    const limiter = createRateLimiter({ limit: 2, windowMs: MINUTE });
    limiter.record("a", 0);
    limiter.record("a", 30_000);
    expect(limiter.peek("a", 45_500)).toEqual({ ok: false, retryAfterSeconds: 15 });
  });

  it("never asks to wait less than 1 second", () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: MINUTE });
    limiter.record("a", 0);
    expect(limiter.peek("a", MINUTE - 1)).toEqual({ ok: false, retryAfterSeconds: 1 });
  });

  it("drops the oldest keys when it's tracking too many", () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: MINUTE, maxKeys: 2 });
    limiter.record("a", 0);
    limiter.record("b", 1);
    limiter.record("c", 2); // Pushes out "a", the oldest.

    expect(limiter.peek("a", 3).ok).toBe(true);
    expect(limiter.peek("b", 3).ok).toBe(false);
    expect(limiter.peek("c", 3).ok).toBe(false);
  });

  it("drops expired keys before evicting active ones", () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: MINUTE, maxKeys: 2 });
    limiter.record("old", 0);
    limiter.record("active", MINUTE);
    limiter.record("new", MINUTE + 1); // "old" has expired, so "active" stays.

    expect(limiter.peek("active", MINUTE + 2).ok).toBe(false);
    expect(limiter.peek("new", MINUTE + 2).ok).toBe(false);
  });

  it("reset forgets everything", () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: MINUTE });
    limiter.record("a", 0);
    limiter.reset();
    expect(limiter.peek("a", 0).ok).toBe(true);
  });
});

describe("checkAnalyzeLimits", () => {
  beforeEach(() => {
    perVisitorLimiter.reset();
    siteLimiter.reset();
  });

  it("allows 5 analyses per visitor in 10 minutes", () => {
    // Space requests out so the site-wide limit (3 a minute) isn't hit.
    for (let i = 0; i < 5; i++) {
      expect(checkAnalyzeLimits("1.1.1.1", { record: true, now: i * MINUTE }).ok).toBe(true);
    }
    const blocked = checkAnalyzeLimits("1.1.1.1", { now: 5 * MINUTE });
    expect(blocked).toMatchObject({ ok: false, retryAfterSeconds: 300 });
    expect(!blocked.ok && blocked.message).toMatch(/a lot of analyses.*about 5 minutes/);

    // Another visitor is unaffected.
    expect(checkAnalyzeLimits("2.2.2.2", { now: 5 * MINUTE }).ok).toBe(true);
    // The first visitor can try again once their oldest request expires.
    expect(checkAnalyzeLimits("1.1.1.1", { now: 10 * MINUTE }).ok).toBe(true);
  });

  it("allows 3 analyses a minute across the whole site", () => {
    for (const ip of ["1.1.1.1", "2.2.2.2", "3.3.3.3"]) {
      expect(checkAnalyzeLimits(ip, { record: true, now: 0 }).ok).toBe(true);
    }
    const blocked = checkAnalyzeLimits("4.4.4.4", { now: 10_000 });
    expect(blocked).toMatchObject({ ok: false, retryAfterSeconds: 50 });
    expect(!blocked.ok && blocked.message).toMatch(/busy right now.*about 50 seconds/);
  });

  it("doesn't count anything without record: true", () => {
    for (let i = 0; i < 10; i++) checkAnalyzeLimits("1.1.1.1", { now: 0 });
    expect(checkAnalyzeLimits("1.1.1.1", { record: true, now: 0 }).ok).toBe(true);
  });

  it("doesn't use up a site slot when the visitor is blocked", () => {
    for (let i = 0; i < 5; i++) checkAnalyzeLimits("abuser", { record: true, now: i * MINUTE });
    // A blocked visitor hammering the API...
    for (let i = 0; i < 10; i++) checkAnalyzeLimits("abuser", { record: true, now: 5 * MINUTE });
    // ...doesn't stop everyone else.
    for (const ip of ["a", "b", "c"]) {
      expect(checkAnalyzeLimits(ip, { record: true, now: 5 * MINUTE }).ok).toBe(true);
    }
  });
});

describe("getClientIp", () => {
  it("prefers Cloudflare's header, which callers can't fake", () => {
    const headers = new Headers({
      "cf-connecting-ip": "203.0.113.7",
      "x-forwarded-for": "6.6.6.6, 203.0.113.7",
    });
    expect(getClientIp(headers)).toBe("203.0.113.7");
  });

  it("falls back to the first X-Forwarded-For entry", () => {
    expect(getClientIp(new Headers({ "x-forwarded-for": " 198.51.100.4 , 10.0.0.1" }))).toBe(
      "198.51.100.4",
    );
  });

  it("uses one shared key when there are no IP headers", () => {
    expect(getClientIp(new Headers())).toBe("unknown");
  });
});

describe("formatWait", () => {
  it.each([
    [1, "about 1 second"],
    [45, "about 45 seconds"],
    [89, "about 89 seconds"],
    [90, "about 2 minutes"],
    [300, "about 5 minutes"],
  ])("%i seconds -> %s", (seconds, text) => {
    expect(formatWait(seconds)).toBe(text);
  });
});
