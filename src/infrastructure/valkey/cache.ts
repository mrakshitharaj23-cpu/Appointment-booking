import { getValkeyClient } from "@/infrastructure/valkey/client";
import { logger } from "@/shared/utils/logger";

const AVAILABILITY_TTL_SECONDS = 300; // 5 minutes
const PROFILE_TTL_SECONDS = 300; // 5 minutes

export function availabilityCacheKey(hostId: string, date: string): string {
  return `availability:host:${hostId}:${date}`;
}

export function profileCacheKey(username: string): string {
  return `profile:username:${username.toLowerCase()}`;
}

export async function getCachedAvailability<T>(
  hostId: string,
  date: string,
  appointmentTypeId: string,
): Promise<T | null> {
  const client = getValkeyClient();
  if (!client) return null;

  try {
    const key = availabilityCacheKey(hostId, date);
    const raw = await client.hget(key, appointmentTypeId);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch (err) {
    logger.warn("Failed to read availability cache", {
      service: "valkey-cache",
      hostId,
      date,
      error: err instanceof Error ? err.message : String(err),
    });
    return null;
  }
}

export async function setCachedAvailability<T>(
  hostId: string,
  date: string,
  appointmentTypeId: string,
  payload: T,
  ttlSeconds = AVAILABILITY_TTL_SECONDS,
): Promise<void> {
  const client = getValkeyClient();
  if (!client) return;

  try {
    const key = availabilityCacheKey(hostId, date);
    await client.hset(key, appointmentTypeId, JSON.stringify(payload));
    await client.expire(key, ttlSeconds);
  } catch (err) {
    logger.warn("Failed to write availability cache", {
      service: "valkey-cache",
      hostId,
      date,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

export async function invalidateAvailabilityDate(hostId: string, date: string): Promise<void> {
  const client = getValkeyClient();
  if (!client) return;

  try {
    await client.del(availabilityCacheKey(hostId, date));
  } catch (err) {
    logger.warn("Failed to invalidate availability cache date", {
      service: "valkey-cache",
      hostId,
      date,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

export async function invalidateAllHostAvailability(hostId: string): Promise<void> {
  const client = getValkeyClient();
  if (!client) return;

  try {
    const pattern = `availability:host:${hostId}:*`;
    let cursor = "0";
    do {
      const [nextCursor, keys] = await client.scan(cursor, "MATCH", pattern, "COUNT", 100);
      cursor = nextCursor;
      if (keys.length > 0) {
        await client.del(...keys);
      }
    } while (cursor !== "0");
  } catch (err) {
    logger.warn("Failed to invalidate all host availability caches", {
      service: "valkey-cache",
      hostId,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

export async function getCachedProfile<T>(username: string): Promise<T | null> {
  const client = getValkeyClient();
  if (!client) return null;

  try {
    const raw = await client.get(profileCacheKey(username));
    return raw ? (JSON.parse(raw) as T) : null;
  } catch (err) {
    logger.warn("Failed to read profile cache", {
      service: "valkey-cache",
      username,
      error: err instanceof Error ? err.message : String(err),
    });
    return null;
  }
}

export async function setCachedProfile<T>(
  username: string,
  payload: T,
  ttlSeconds = PROFILE_TTL_SECONDS,
): Promise<void> {
  const client = getValkeyClient();
  if (!client) return;

  try {
    await client.set(profileCacheKey(username), JSON.stringify(payload), "EX", ttlSeconds);
  } catch (err) {
    logger.warn("Failed to write profile cache", {
      service: "valkey-cache",
      username,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

export async function invalidateProfileCache(username: string): Promise<void> {
  const client = getValkeyClient();
  if (!client) return;

  try {
    await client.del(profileCacheKey(username));
  } catch (err) {
    logger.warn("Failed to invalidate profile cache", {
      service: "valkey-cache",
      username,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}
