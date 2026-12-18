import type { PrismaClient } from '@prisma/client';
import type { SignInEventReader } from '../domain/index.js';

export function createPrismaSignInEventReader(prisma: PrismaClient): SignInEventReader {
  return {
    async listRecentByUserId(userId, limit) {
      return prisma.signInEvent.findMany({
        where: { userId },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: limit,
        select: { id: true, userId: true, createdAt: true },
      });
    },
  };
}
