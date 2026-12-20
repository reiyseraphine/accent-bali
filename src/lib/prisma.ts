import { PrismaClient } from '@prisma/client';

// Cache instance di globalThis supaya hot-reload dev tidak membuka koneksi baru terus-menerus.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: import.meta.env.DEV ? ['warn', 'error'] : ['error'],
  });

if (import.meta.env.DEV) globalForPrisma.prisma = prisma;
