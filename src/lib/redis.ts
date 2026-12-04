import Redis from "ioredis";

/**
 * Redis layer with automatic in-memory fallback.
 * Used for: rate limiting, SIWE nonces, live counters, session pinning.
 * If REDIS_URL is empty or unreachable, a process-local Map keeps
 * everything working (fine for dev/preview; use Redis in production).
 */

type MemEntry = { value: string; expiresAt: number | null };

const globalCache = globalThis as unknown as {
  potluckRedis?: Redis | null;
  potluckRedisFailed?: boolean;
  potluckMem?: Map<string, MemEntry>;
};

function mem(): Map<string, MemEntry> {
  if (!globalCache.potluckMem) globalCache.potluckMem = new Map();
  return globalCache.potluckMem;
}

function getRedis(): Redis | null {
  if (globalCache.potluckRedisFailed) return null;
  if (globalCache.potluckRedis !== undefined) return globalCache.potluckRedis;

  const url = process.env.REDIS_URL;
  if (!url) {
    globalCache.potluckRedisFailed = true;
    globalCache.potluckRedis = null;
    return null;
  }
  try {
    const client = new Redis(url, {
      maxRetriesPerRequest: 1,
      lazyConnect: true,
      connectTimeout: 3000,
      retryStrategy: () => null, // do not spin forever
    });
    client.on("error", () => {
      globalCache.potluckRedisFailed = true;
    });
    client.connect().catch(() => {
      globalCache.potluckRedisFailed = true;
    });
    globalCache.potluckRedis = client;
    return client;
  } catch {
    globalCache.potluckRedisFailed = true;
    globalCache.potluckRedis = null;
    return null;
  }
}

export const redis = {
  async get(key: string): Promise<string | null> {
    const client = getRedis();
    if (client && client.status === "ready") {
      try {
        return await client.get(key);
      } catch {
        /* fall through to memory */
      }
    }
    const entry = mem().get(key);
    if (!entry) return null;
    if (entry.expiresAt && entry.expiresAt < Date.now()) {
      mem().delete(key);
      return null;
    }
    return entry.value;
  },

  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    const client = getRedis();
    if (client && client.status === "ready") {
      try {
        if (ttlSeconds) await client.set(key, value, "EX", ttlSeconds);
        else await client.set(key, value);
        return;
      } catch {
        /* fall through to memory */
      }
    }
    mem().set(key, {
      value,
      expiresAt: ttlSeconds ? Date.now() + ttlSeconds * 1000 : null,
    });
  },

  async del(key: string): Promise<void> {
    const client = getRedis();
    if (client && client.status === "ready") {
      try {
        await client.del(key);
        return;
      } catch {
        /* fall through */
      }
    }
    mem().delete(key);
  },

  async incrTtl(key: string, ttlSeconds: number): Promise<number> {
    // Atomic counter with a TTL window - the basis of rate limiting.
    const client = getRedis();
    if (client && client.status === "ready") {
      try {
        const pipeline = client.multi();
        pipeline.incr(key);
        pipeline.ttl(key);
        const result = await pipeline.exec();
        const count = Number(result?.[0]?.[1] ?? 1);
        let ttl = Number(result?.[1]?.[1] ?? -1);
        if (ttl < 0) {
          await client.expire(key, ttlSeconds);
          ttl = ttlSeconds;
        }
        return count;
      } catch {
        /* fall through to memory */
      }
    }
    const entry = mem().get(key);
    const now = Date.now();
    if (!entry || (entry.expiresAt && entry.expiresAt < now)) {
      mem().set(key, { value: "1", expiresAt: now + ttlSeconds * 1000 });
      return 1;
    }
    const count = Number(entry.value) + 1;
    mem().set(key, { value: String(count), expiresAt: entry.expiresAt });
    return count;
  },
};
