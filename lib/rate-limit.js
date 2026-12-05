import { redis } from "./redis";

const BUCKET_LIMITS = {
  ai: { FREE: 20, PRO: 200 },
  dashboard: { FREE: 120, PRO: 300 },
  cache: { FREE: 60, PRO: 120 },
};

const WINDOW_SECONDS = 3600; // 1 hour fixed window
const MAX_MEMORY_ENTRIES = 5000;
const memoryFallbackStore = new Map();

function checkMemoryRateLimit(key, limit) {
  const now = Date.now();
  const existing = memoryFallbackStore.get(key);

  if (!existing || existing.expiresAt <= now) {
    if (memoryFallbackStore.size >= MAX_MEMORY_ENTRIES) {
      for (const [k, v] of memoryFallbackStore.entries()) {
        if (v.expiresAt <= now) {
          memoryFallbackStore.delete(k);
        }
      }
      if (memoryFallbackStore.size >= MAX_MEMORY_ENTRIES) {
        const oldestKey = memoryFallbackStore.keys().next().value;
        if (oldestKey) memoryFallbackStore.delete(oldestKey);
      }
    }

    const entry = { count: 1, expiresAt: now + WINDOW_SECONDS * 1000 };
    memoryFallbackStore.set(key, entry);
    return {
      allowed: true,
      current: 1,
      limit,
      resetInSeconds: WINDOW_SECONDS,
    };
  }

  existing.count += 1;
  const resetInSeconds = Math.max(1, Math.ceil((existing.expiresAt - now) / 1000));

  if (existing.count > limit) {
    return {
      allowed: false,
      current: existing.count,
      limit,
      resetInSeconds,
    };
  }

  return {
    allowed: true,
    current: existing.count,
    limit,
    resetInSeconds,
  };
}

/**
 * Perform Redis-based rate limiting (with in-memory fallback when Redis is unavailable).
 * Uses authenticated Clerk userId rather than spoofable client IP headers.
 *
 * @param {string} userId - Authenticated Clerk userId
 * @param {boolean} isPro - Whether user is on Pro plan according to Convex/billing
 * @param {"ai" | "dashboard" | "cache"} [bucket="ai"] - Rate-limit bucket
 * @returns {Promise<{ allowed: boolean, current: number, limit: number, resetInSeconds: number }>}
 */
export async function checkRateLimit(userId, isPro = false, bucket = "ai") {
  const bucketConfig = BUCKET_LIMITS[bucket] || BUCKET_LIMITS.ai;
  const limit = isPro ? bucketConfig.PRO : bucketConfig.FREE;

  if (!userId) {
    return { allowed: false, current: 0, limit, resetInSeconds: WINDOW_SECONDS };
  }

  const key = `rate:${bucket}:${userId}`;

  if (!redis) {
    return checkMemoryRateLimit(key, limit);
  }

  try {
    const current = await redis.incr(key);

    if (current === 1) {
      await redis.expire(key, WINDOW_SECONDS);
    }

    const ttl = await redis.ttl(key);
    const resetInSeconds = ttl > 0 ? ttl : WINDOW_SECONDS;

    if (current > limit) {
      console.warn(`🚨 Redis rate limit exceeded for ${key} [${current}/${limit}]`);
      return {
        allowed: false,
        current,
        limit,
        resetInSeconds,
      };
    }

    return {
      allowed: true,
      current,
      limit,
      resetInSeconds,
    };
  } catch (error) {
    console.error(`Redis rate limit error for ${key}:`, error.message);
    return checkMemoryRateLimit(key, limit);
  }
}

export function getRateLimitHeaders(rateLimit) {
  const remaining = Math.max(0, (rateLimit?.limit || 0) - (rateLimit?.current || 0));
  return {
    "X-RateLimit-Limit": String(rateLimit?.limit ?? 0),
    "X-RateLimit-Remaining": String(remaining),
    "X-RateLimit-Reset": String(rateLimit?.resetInSeconds ?? WINDOW_SECONDS),
    ...(rateLimit && !rateLimit.allowed
      ? { "Retry-After": String(rateLimit.resetInSeconds ?? WINDOW_SECONDS) }
      : {}),
  };
}
