import { getValkeyClient } from "@/infrastructure/valkey/client";
import { logger } from "@/shared/utils/logger";

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAfterSeconds: number;
}

export async function checkRateLimit(
  scope: string,
  identifier: string,
  limit: number,
  windowSeconds: number,
): Promise<RateLimitResult> {
  const client = getValkeyClient();
  if (!client) {
    return { allowed: true, remaining: limit, resetAfterSeconds: windowSeconds };
  }

  const key = `ratelimit:${scope}:${identifier}`;

  try {
    const current = await client.incr(key);
    if (current === 1) {
      await client.expire(key, windowSeconds);
    }
    const ttl = await client.ttl(key);
    const remaining = Math.max(0, limit - current);
    return {
      allowed: current <= limit,
      remaining,
      resetAfterSeconds: ttl > 0 ? ttl : windowSeconds,
    };
  } catch (err) {
    logger.warn("Valkey rate limiter failed; allowing request", {
      service: "valkey-ratelimit",
      key,
      error: err instanceof Error ? err.message : String(err),
    });
    return { allowed: true, remaining: limit, resetAfterSeconds: windowSeconds };
  }
}
