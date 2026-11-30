import { getValkeyClient } from "@/infrastructure/valkey/client";
import { logger } from "@/shared/utils/logger";

const IDEMPOTENCY_TTL_SECONDS = 86_400; // 24 hours
const IN_PROGRESS_TTL_SECONDS = 60;

export type IdempotencyRecord =
  | { status: "IN_PROGRESS" }
  | { status: "COMPLETED"; bookingId: string };

export function idempotencyCacheKey(hostId: string, key: string): string {
  return `idempotency:booking:${hostId}:${key}`;
}

export async function getIdempotencyRecord(
  hostId: string,
  key: string,
): Promise<IdempotencyRecord | null> {
  const client = getValkeyClient();
  if (!client) return null;

  try {
    const raw = await client.get(idempotencyCacheKey(hostId, key));
    return raw ? (JSON.parse(raw) as IdempotencyRecord) : null;
  } catch (err) {
    logger.warn("Failed to read idempotency cache", {
      service: "valkey-idempotency",
      error: err instanceof Error ? err.message : String(err),
    });
    return null;
  }
}

export async function claimIdempotencyInProgress(
  hostId: string,
  key: string,
): Promise<boolean> {
  const client = getValkeyClient();
  if (!client) return true;

  try {
    const res = await client.set(
      idempotencyCacheKey(hostId, key),
      JSON.stringify({ status: "IN_PROGRESS" } satisfies IdempotencyRecord),
      "EX",
      IN_PROGRESS_TTL_SECONDS,
      "NX",
    );
    return res === "OK";
  } catch (err) {
    logger.warn("Failed to claim idempotency key in Valkey", {
      service: "valkey-idempotency",
      error: err instanceof Error ? err.message : String(err),
    });
    return true;
  }
}

export async function storeCompletedIdempotency(
  hostId: string,
  key: string,
  bookingId: string,
): Promise<void> {
  const client = getValkeyClient();
  if (!client) return;

  try {
    await client.set(
      idempotencyCacheKey(hostId, key),
      JSON.stringify({ status: "COMPLETED", bookingId } satisfies IdempotencyRecord),
      "EX",
      IDEMPOTENCY_TTL_SECONDS,
    );
  } catch (err) {
    logger.warn("Failed to store completed idempotency key", {
      service: "valkey-idempotency",
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

export async function clearIdempotencyKey(hostId: string, key: string): Promise<void> {
  const client = getValkeyClient();
  if (!client) return;

  try {
    await client.del(idempotencyCacheKey(hostId, key));
  } catch (err) {
    logger.warn("Failed to clear idempotency key", {
      service: "valkey-idempotency",
      error: err instanceof Error ? err.message : String(err),
    });
  }
}
