import type { PrismaClient } from '@prisma/client';
import type { UserPreferencesRepository } from '../domain/index.js';

export function createPrismaUserPreferencesRepository(
  prisma: PrismaClient,
): UserPreferencesRepository {
  return {
    async setDefaultOrigin(userId, origin) {
      await prisma.user.update({
        where: { id: userId },
        data: { defaultOrigin: origin },
      });
    },
  };
}
