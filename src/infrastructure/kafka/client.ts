import { readFileSync } from "node:fs";
import type { ConnectionOptions } from "node:tls";
import { Kafka, logLevel, type SASLOptions } from "kafkajs";
import { getKafkaConfig, hasKafkaConfig } from "@/config/env";
import { KAFKA_TOPICS } from "@/events/contracts";
import { logger } from "@/shared/utils/logger";

const globalForKafka = globalThis as unknown as {
  kafka?: Kafka;
};

/**
 * Resolves a PEM certificate/key from either inline PEM content (supporting escaped `\n`)
 * or a filesystem path, returning undefined when empty.
 */
export function resolvePemOrPath(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;

  if (trimmed.includes("-----BEGIN ")) {
    return trimmed.replace(/\\n/g, "\n");
  }

  return readFileSync(trimmed, "utf8");
}

export function buildKafkaSslOptions(config: {
  KAFKA_SSL: boolean;
  KAFKA_CA_CERT?: string;
  KAFKA_ACCESS_CERT?: string;
  KAFKA_ACCESS_KEY?: string;
}): boolean | ConnectionOptions {
  if (!config.KAFKA_SSL) return false;

  const ca = resolvePemOrPath(config.KAFKA_CA_CERT);
  const cert = resolvePemOrPath(config.KAFKA_ACCESS_CERT);
  const key = resolvePemOrPath(config.KAFKA_ACCESS_KEY);

  return {
    rejectUnauthorized: true,
    ...(ca ? { ca: [ca] } : {}),
    ...(cert ? { cert } : {}),
    ...(key ? { key } : {}),
  };
}

export function createKafkaClient(): Kafka {
  const config = getKafkaConfig();

  const sasl: SASLOptions | undefined =
    config.KAFKA_USERNAME && config.KAFKA_PASSWORD
      ? {
          mechanism: config.KAFKA_SASL_MECHANISM,
          username: config.KAFKA_USERNAME,
          password: config.KAFKA_PASSWORD,
        }
      : undefined;

  const ssl = buildKafkaSslOptions(config);

  return new Kafka({
    clientId: config.KAFKA_CLIENT_ID,
    brokers: config.brokers,
    ssl,
    sasl,
    logLevel: logLevel.WARN,
    retry: {
      initialRetryTime: 300,
      retries: 5,
    },
  });
}

export function getKafkaClient(): Kafka {
  if (!globalForKafka.kafka) {
    globalForKafka.kafka = createKafkaClient();
  }
  return globalForKafka.kafka;
}

export async function ensureKafkaTopics(): Promise<void> {
  if (!hasKafkaConfig()) return;
  const kafka = getKafkaClient();
  const admin = kafka.admin();
  await admin.connect();
  try {
    const existing = await admin.listTopics();
    const required = Object.values(KAFKA_TOPICS);
    const missing = required.filter((t) => !existing.includes(t));
    if (missing.length > 0) {
      await admin.createTopics({
        waitForLeaders: true,
        topics: missing.map((topic) => ({
          topic,
          numPartitions: 1,
          replicationFactor: 1,
        })),
      });
      logger.info("Created missing Kafka topics", { service: "kafka-admin", topics: missing });
    }
  } catch (err) {
    // Some managed Aiven Kafka plans auto-create or restrict admin topic creation
    logger.warn("Unable to verify/create Kafka topics via admin API", {
      service: "kafka-admin",
      error: err instanceof Error ? err.message : String(err),
    });
  } finally {
    await admin.disconnect().catch(() => undefined);
  }
}
