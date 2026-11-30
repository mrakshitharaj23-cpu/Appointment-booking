import { PrismaClient } from "@prisma/client";
import { getDatabaseConfig } from "@/config/env";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

export function getPrisma(): PrismaClient {
  if (!globalForPrisma.prisma) {
    const { DATABASE_URL } = getDatabaseConfig();
    globalForPrisma.prisma = new PrismaClient({
      datasources: {
        db: { url: DATABASE_URL },
      },
      log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
    });
  }
  return globalForPrisma.prisma;
}
