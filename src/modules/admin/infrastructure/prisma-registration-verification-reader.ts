import type { PrismaClient } from '@prisma/client';
import type { RegistrationVerificationReader } from '../domain/index.js';

export function createPrismaRegistrationVerificationReader(
  prisma: PrismaClient,
): RegistrationVerificationReader {
  return {
    async listRegisteredSince(since) {
      return prisma.user.findMany({
        where: { createdAt: { gte: since } },
        select: { createdAt: true, emailVerifiedAt: true },
      });
    },
  };
}
