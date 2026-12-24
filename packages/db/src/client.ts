import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  __dentalPrisma?: PrismaClient;
};

export const prisma: PrismaClient =
  globalForPrisma.__dentalPrisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.__dentalPrisma = prisma;
}
