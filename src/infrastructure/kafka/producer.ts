import type { Producer } from "kafkajs";
import { getKafkaClient } from "@/infrastructure/kafka/client";
import { logger } from "@/shared/utils/logger";

const globalForProducer = globalThis as unknown as {
  kafkaProducer?: Producer;
  kafkaProducerConnected?: boolean;
};

export async function getKafkaProducer(): Promise<Producer> {
  if (!globalForProducer.kafkaProducer) {
    const kafka = getKafkaClient();
    globalForProducer.kafkaProducer = kafka.producer({
      allowAutoTopicCreation: true,
      idempotent: true,
    });
  }

  if (!globalForProducer.kafkaProducerConnected) {
    await globalForProducer.kafkaProducer.connect();
    globalForProducer.kafkaProducerConnected = true;
    logger.info("Kafka producer connected", { service: "kafka-producer" });
  }

  return globalForProducer.kafkaProducer;
}

export async function publishKafkaMessage(params: {
  topic: string;
  key: string;
  value: unknown;
  headers?: Record<string, string>;
}): Promise<void> {
  const producer = await getKafkaProducer();
  await producer.send({
    topic: params.topic,
    messages: [
      {
        key: params.key,
        value: JSON.stringify(params.value),
        headers: params.headers,
      },
    ],
  });
}

export async function disconnectKafkaProducer(): Promise<void> {
  if (globalForProducer.kafkaProducer && globalForProducer.kafkaProducerConnected) {
    await globalForProducer.kafkaProducer.disconnect();
    globalForProducer.kafkaProducerConnected = false;
  }
}
