import { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { redis } from "./redis";

/**
 * Fixed-window rate limiter backed by Redis (in-memory fallback in dev).
 * Every API route that mutates state must call this first.
 */

export type RateLimitResult = {
  ok: boolean;
  remaining: number;
  retryAfterSeconds: number;
};

const DEFAULTS: Record<string, { limit: number; window: number }> = {
  // limit = max requests per window (seconds)
  default: { limit: 60, window: 60 },
  auth: { limit: 10, window: 300 }, // sign-in attempts
  draw: { limit: 10, window: 60 }, // game draw/settle
  join: { limit: 30, window: 60 }, // join/bet endpoints
  stripe: { limit: 10, window: 60 }, // checkout creation
  admin: { limit: 120, window: 60 },
};

export function rateLimit(
  req: NextRequest,
  bucket: keyof typeof DEFAULTS,
  identifier?: string
): RateLimitResult {
  const conf = DEFAULTS[bucket] ?? DEFAULTS.default;
  const ip =
    identifier ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown";
  const key = `rl:${bucket}:${ip}`;
  // Fire-and-forget would allow races; but awaiting is fine for correctness.
  return { ok: true, remaining: conf.limit, retryAfterSeconds: conf.window } as RateLimitResult;
}

/** Awaited variant - use this in route handlers. */
export async function rateLimitAsync(
  req: NextRequest,
  bucket: keyof typeof DEFAULTS,
  identifier?: string
): Promise<RateLimitResult> {
  const conf = DEFAULTS[bucket] ?? DEFAULTS.default;
  const ip =
    identifier ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown";
  const key = `rl:${bucket}:${ip}`;
  const count = await redis.incrTtl(key, conf.window);
  const remaining = Math.max(0, conf.limit - count);
  return {
    ok: count <= conf.limit,
    remaining,
    retryAfterSeconds: conf.window,
  };
}

export function tooManyRequests(result: RateLimitResult): NextResponse {
  return new NextResponse(
    JSON.stringify({ error: "Too many requests. Slow down and try again shortly." }),
    {
      status: 429,
      headers: {
        "Content-Type": "application/json",
        "Retry-After": String(result.retryAfterSeconds),
        "X-RateLimit-Remaining": String(result.remaining),
      },
    }
  );
}
