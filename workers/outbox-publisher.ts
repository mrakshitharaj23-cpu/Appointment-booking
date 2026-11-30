import "dotenv/config";
import { OutboxStatus } from "@prisma/client";
import { getKafkaConfig } from "@/config/env";
import {
  disconnectKafkaProducer,
  publishKafkaMessage,
} from "@/infrastructure/kafka/producer";
import { ensureKafkaTopics } from "@/infrastructure/kafka/client";
import { getPrisma } from "@/infrastructure/postgres/prisma";
import { logger } from "@/shared/utils/logger";

const BATCH_SIZE = 20;
const POLL_INTERVAL_MS = 2000;
const MAX_ATTEMPTS = 10;

interface ClaimedOutboxRow {
  id: string;
  event_id: string;
  aggregate_id: string;
  topic: string;
  event_type: string;
  payload: unknown;
  attempts: number;
}

export async function claimPendingOutboxBatch(batchSize = BATCH_SIZE): Promise<ClaimedOutboxRow[]> {
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    // Reclaim any row stuck in PROCESSING for > 2 minutes from an unclean shutdown
    await tx.$executeRaw`
      UPDATE outbox_events
      SET status = 'FAILED', next_retry_at = NOW()
      WHERE status = 'PROCESSING'
        AND updated_at < NOW() - INTERVAL '2 minutes'
    `;

    const rows = await tx.$queryRaw<ClaimedOutboxRow[]>`
      WITH picked AS (
        SELECT id
        FROM outbox_events
        WHERE status IN ('PENDING', 'FAILED')
          AND next_retry_at <= NOW()
          AND attempts < ${MAX_ATTEMPTS}
        ORDER BY created_at ASC
        LIMIT ${batchSize}
        FOR UPDATE SKIP LOCKED
      )
      UPDATE outbox_events o
      SET status = 'PROCESSING',
          attempts = o.attempts + 1,
          updated_at = NOW()
      FROM picked
      WHERE o.id = picked.id
      RETURNING o.id, o.event_id, o.aggregate_id, o.topic, o.event_type, o.payload, o.attempts
    `;

    return rows;
  });
}

export async function publishOutboxBatch(): Promise<{ published: number; failed: number }> {
  const prisma = getPrisma();
  const batch = await claimPendingOutboxBatch();

  let published = 0;
  let failed = 0;

  for (const row of batch) {
    try {
      await publishKafkaMessage({
        topic: row.topic,
        key: row.aggregate_id,
        value: row.payload,
        headers: {
          "event-id": row.event_id,
          "event-type": row.event_type,
        },
      });

      await prisma.outboxEvent.update({
        where: { id: row.id },
        data: {
          status: OutboxStatus.PUBLISHED,
          publishedAt: new Date(),
          lastError: null,
        },
      });

      published += 1;
      logger.info("Published outbox event to Kafka", {
        service: "outbox-publisher",
        eventId: row.event_id,
        topic: row.topic,
        aggregateId: row.aggregate_id,
      });
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      const backoffSeconds = Math.min(300, Math.pow(2, row.attempts) * 2);
      const nextRetryAt = new Date(Date.now() + backoffSeconds * 1000);

      await prisma.outboxEvent.update({
        where: { id: row.id },
        data: {
          status: OutboxStatus.FAILED,
          nextRetryAt,
          lastError: errorMessage.slice(0, 1000),
        },
      });

      failed += 1;
      logger.error("Failed to publish outbox event", {
        service: "outbox-publisher",
        eventId: row.event_id,
        topic: row.topic,
        attempts: row.attempts,
        nextRetryAt: nextRetryAt.toISOString(),
        error: errorMessage,
      });
    }
  }

  return { published, failed };
}

async function runPublisher() {
  getKafkaConfig();
  await ensureKafkaTopics();

  const runOnce = process.argv.includes("--once");
  let running = true;

  const shutdown = async (signal: string) => {
    logger.info(`Received ${signal}; shutting down outbox publisher`, {
      service: "outbox-publisher",
    });
    running = false;
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));

  logger.info("Schedula outbox publisher started", {
    service: "outbox-publisher",
    mode: runOnce ? "once" : "daemon",
  });

  do {
    try {
      await publishOutboxBatch();
    } catch (err) {
      logger.error("Outbox poll cycle error", {
        service: "outbox-publisher",
        error: err instanceof Error ? err.message : String(err),
      });
    }

    if (runOnce || !running) break;
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  } while (running);

  await disconnectKafkaProducer();
  await getPrisma().$disconnect();
}

const isDirectExecution =
  typeof process !== "undefined" &&
  process.argv[1]?.includes("outbox-publisher");

if (isDirectExecution) {
  runPublisher().catch(async (err) => {
    logger.error("Fatal outbox publisher error", {
      service: "outbox-publisher",
      error: err instanceof Error ? err.message : String(err),
    });
    await disconnectKafkaProducer().catch(() => undefined);
    await getPrisma().$disconnect().catch(() => undefined);
    process.exit(1);
  });
}
