import { NextResponse } from "next/server";
import { hasKafkaConfig, inspectEnvHealth } from "@/config/env";
import { getPrisma } from "@/infrastructure/postgres/prisma";
import { pingValkey } from "@/infrastructure/valkey/client";

export async function GET() {
  const env = inspectEnvHealth();

  let postgres: { connected: boolean; error?: string } = { connected: false };
  if (env.postgres.configured) {
    try {
      await getPrisma().$queryRaw`SELECT 1`;
      postgres = { connected: true };
    } catch (err) {
      postgres = {
        connected: false,
        error: err instanceof Error ? err.message : "PostgreSQL connection failed",
      };
    }
  } else {
    postgres = { connected: false, error: env.postgres.error };
  }

  const valkey = await pingValkey();

  const status = postgres.connected ? 200 : 503;
  return NextResponse.json(
    {
      ok: postgres.connected,
      service: "schedula",
      timestamp: new Date().toISOString(),
      dependencies: {
        postgres,
        valkey,
        kafka: {
          configured: hasKafkaConfig(),
          error: env.kafka.error,
        },
        smtp: env.smtp,
      },
    },
    { status },
  );
}
