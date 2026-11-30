import "dotenv/config";
import { getKafkaConfig } from "@/config/env";
import {
  APPOINTMENT_CANCELLED_TOPIC,
  APPOINTMENT_CREATED_TOPIC,
  NOTIFICATION_CONSUMER_GROUP,
  parseKafkaEvent,
} from "@/events/contracts";
import { ensureKafkaTopics, getKafkaClient } from "@/infrastructure/kafka/client";
import { getPrisma } from "@/infrastructure/postgres/prisma";
import { notificationsService } from "@/modules/notifications/notifications.service";
import { logger } from "@/shared/utils/logger";

const MAX_PROCESSING_RETRIES = 3;

async function processWithRetries(topic: string, rawValue: string): Promise<void> {
  const event = parseKafkaEvent(topic, rawValue);

  let lastError: unknown;
  for (let attempt = 1; attempt <= MAX_PROCESSING_RETRIES; attempt++) {
    try {
      await notificationsService.processDomainEvent(event);
      return;
    } catch (err) {
      lastError = err;
      logger.warn("Notification processing attempt failed; retrying", {
        service: "notification-worker",
        eventId: event.eventId,
        attempt,
        maxRetries: MAX_PROCESSING_RETRIES,
        error: err instanceof Error ? err.message : String(err),
      });
      if (attempt < MAX_PROCESSING_RETRIES) {
        await new Promise((r) => setTimeout(r, attempt * 1000));
      }
    }
  }

  throw lastError;
}

async function runNotificationWorker() {
  getKafkaConfig();
  await ensureKafkaTopics();

  const kafka = getKafkaClient();
  const consumer = kafka.consumer({
    groupId: NOTIFICATION_CONSUMER_GROUP,
  });

  await consumer.connect();
  await consumer.subscribe({
    topic: APPOINTMENT_CREATED_TOPIC,
    fromBeginning: true,
  });
  await consumer.subscribe({
    topic: APPOINTMENT_CANCELLED_TOPIC,
    fromBeginning: true,
  });

  logger.info("Schedula notification worker listening", {
    service: "notification-worker",
    groupId: NOTIFICATION_CONSUMER_GROUP,
    topics: [APPOINTMENT_CREATED_TOPIC, APPOINTMENT_CANCELLED_TOPIC],
  });

  const shutdown = async (signal: string) => {
    logger.info(`Received ${signal}; disconnecting notification worker`, {
      service: "notification-worker",
    });
    await consumer.disconnect();
    await getPrisma().$disconnect();
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));

  await consumer.run({
    autoCommit: false,
    eachMessage: async ({ topic, partition, message }) => {
      const rawValue = message.value?.toString("utf8");
      if (!rawValue) {
        logger.warn("Skipping empty Kafka message", {
          service: "notification-worker",
          topic,
          partition,
          offset: message.offset,
        });
        await consumer.commitOffsets([
          {
            topic,
            partition,
            offset: (BigInt(message.offset) + BigInt(1)).toString(),
          },
        ]);
        return;
      }

      try {
        await processWithRetries(topic, rawValue);

        await consumer.commitOffsets([
          {
            topic,
            partition,
            offset: (BigInt(message.offset) + BigInt(1)).toString(),
          },
        ]);
      } catch (err) {
        logger.error("Failed to process Kafka message; offset NOT committed", {
          service: "notification-worker",
          topic,
          partition,
          offset: message.offset,
          error: err instanceof Error ? err.message : String(err),
        });
        throw err;
      }
    },
  });
}

const isDirectExecution =
  typeof process !== "undefined" &&
  process.argv[1]?.includes("notification-worker");

if (isDirectExecution) {
  runNotificationWorker().catch(async (err) => {
    logger.error("Fatal notification worker error", {
      service: "notification-worker",
      error: err instanceof Error ? err.message : String(err),
    });
    await getPrisma().$disconnect().catch(() => undefined);
    process.exit(1);
  });
}
