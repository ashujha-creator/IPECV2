
import "server-only";

import { PrismaClient } from "@/app/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";

const globalForPrisma = globalThis as typeof globalThis & {
  prisma?: PrismaClient;
};

function createPrismaClient(): PrismaClient {
  const connectionString = process.env.DATABASE_URL;

  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is missing. Configure your PostgreSQL connection string.",
    );
  }

  const pool = new Pool({
    connectionString,

    // Conservative starting point for a single application server.
    max: 10,

    // Close idle connections after 30 seconds.
    idleTimeoutMillis: 30_000,

    // Fail rather than waiting indefinitely for a connection.
    connectionTimeoutMillis: 5_000,
  });

  const adapter = new PrismaPg(pool);

  return new PrismaClient({
    adapter,
  });
}

function getPrismaClient(): PrismaClient {
  if (!globalForPrisma.prisma) {
    globalForPrisma.prisma = createPrismaClient();
  }

  return globalForPrisma.prisma;
}

// Lazy initialization is retained for compatibility with the
// project's existing Turbopack setup.
export const prisma = new Proxy({} as PrismaClient, {
  get(_target, property: string | symbol) {
    const client = getPrismaClient();

    const value = Reflect.get(client, property, client);

    // Preserve the Prisma client's context when accessing methods.
    return typeof value === "function"
      ? value.bind(client)
      : value;
  },
});
