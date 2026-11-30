import Redis from "ioredis";
import { getValkeyConfig, hasValkeyConfig } from "@/config/env";
import { logger } from "@/shared/utils/logger";

const globalForValkey = globalThis as unknown as {
  valkey?: Redis;
  valkeyErrorLogged?: boolean;
};

export function getValkeyClient(): Redis | null {
  if (!hasValkeyConfig()) {
    return null;
  }

  if (!globalForValkey.valkey) {
    const { VALKEY_URL } = getValkeyConfig();
    const isTls = VALKEY_URL.startsWith("rediss://");

    const client = new Redis(VALKEY_URL, {
      maxRetriesPerRequest: 2,
      enableReadyCheck: true,
      lazyConnect: true,
      connectTimeout: 5000,
      ...(isTls ? { tls: { rejectUnauthorized: true } } : {}),
    });

    client.on("error", (err) => {
      if (!globalForValkey.valkeyErrorLogged) {
        logger.warn("Valkey connection error; degrading gracefully where safe", {
          service: "valkey",
          error: err.message,
        });
        globalForValkey.valkeyErrorLogged = true;
      }
    });

    client.on("ready", () => {
      globalForValkey.valkeyErrorLogged = false;
    });

    globalForValkey.valkey = client;
  }

  return globalForValkey.valkey;
}

export async function pingValkey(): Promise<{ connected: boolean; latencyMs?: number; error?: string }> {
  const client = getValkeyClient();
  if (!client) {
    return { connected: false, error: "VALKEY_URL is not configured" };
  }
  const start = Date.now();
  try {
    if (client.status === "wait") {
      await client.connect();
    }
    const pong = await client.ping();
    return { connected: pong === "PONG", latencyMs: Date.now() - start };
  } catch (err) {
    return {
      connected: false,
      error: err instanceof Error ? err.message : "Failed to ping Valkey",
    };
  }
}
