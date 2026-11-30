import { randomUUID } from "node:crypto";
import { getValkeyClient } from "@/infrastructure/valkey/client";
import { logger } from "@/shared/utils/logger";

const DEFAULT_LOCK_TTL_MS = 15_000;

const RELEASE_LOCK_LUA = `
if redis.call("get", KEYS[1]) == ARGV[1] then
  return redis.call("del", KEYS[1])
else
  return 0
end
`;

export function slotLockKey(hostId: string, date: string, timeHHmm: string): string {
  return `lock:host${hostId}:${date}:${timeHHmm}`;
}

export interface SlotLockHandle {
  key: string;
  token: string;
  acquired: boolean;
  /** False when Valkey is unavailable and lock was bypassed to let PostgreSQL decide */
  enforced: boolean;
}

export async function acquireSlotLock(
  hostId: string,
  date: string,
  timeHHmm: string,
  ttlMs = DEFAULT_LOCK_TTL_MS,
): Promise<SlotLockHandle> {
  const key = slotLockKey(hostId, date, timeHHmm);
  const token = randomUUID();
  const client = getValkeyClient();

  if (!client) {
    return { key, token, acquired: true, enforced: false };
  }

  try {
    const result = await client.set(key, token, "PX", ttlMs, "NX");
    return {
      key,
      token,
      acquired: result === "OK",
      enforced: true,
    };
  } catch (err) {
    logger.warn("Valkey slot lock error; falling back to PostgreSQL transaction lock", {
      service: "valkey-lock",
      key,
      error: err instanceof Error ? err.message : String(err),
    });
    return { key, token, acquired: true, enforced: false };
  }
}

export async function releaseSlotLock(handle: SlotLockHandle): Promise<void> {
  if (!handle.enforced || !handle.acquired) return;
  const client = getValkeyClient();
  if (!client) return;

  try {
    await client.eval(RELEASE_LOCK_LUA, 1, handle.key, handle.token);
  } catch (err) {
    logger.warn("Failed to release Valkey slot lock", {
      service: "valkey-lock",
      key: handle.key,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}
