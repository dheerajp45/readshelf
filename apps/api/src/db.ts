import { PrismaPg } from "@prisma/adapter-pg";
import { env } from "./env.js";
import { PrismaClient } from "./generated/prisma/client.js";

/**
 * One Prisma client for the whole process.
 * Prisma 7 talks to Postgres through a driver adapter; we use node-postgres (`pg`) against Neon (D099).
 *
 * Neon URLs say `sslmode=require`. Today `pg` already treats that as full certificate checking
 * ("verify-full") but warns the meaning will weaken in its next major version — so we ask for
 * verify-full explicitly: same secure behaviour now, and it stays secure after upgrades.
 */
const connectionString = env.DATABASE_URL.replace(
  /([?&])sslmode=(?:require|prefer|verify-ca)(?=&|$)/,
  "$1sslmode=verify-full",
);

/** Fail clearly instead of hanging when the database is asleep or a query runs away. */
const adapter = new PrismaPg({
  connectionString,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 15_000,
  query_timeout: 30_000,
  keepAlive: true,
});

export const prisma = new PrismaClient({ adapter });
