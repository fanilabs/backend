import type { PrismaClient } from '@prisma/client';
import type { UserProfileRepository } from '../domain/index.js';

export function createPrismaUserProfileRepository(prisma: PrismaClient): UserProfileRepository {
  return {
    async updateDisplayName(userId, displayName) {
      return prisma.user.update({
        where: { id: userId },
        data: { displayName },
        select: {
          id: true,
          email: true,
          displayName: true,
          role: true,
          emailVerifiedAt: true,
          createdAt: true,
        },
      });
    },
  };
}
