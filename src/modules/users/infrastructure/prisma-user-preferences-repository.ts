import type { PrismaClient } from '@prisma/client';
import type { UserPreferencesRepository } from '../domain/index.js';

export function createPrismaUserPreferencesRepository(
  prisma: PrismaClient,
): UserPreferencesRepository {
  return {
    async setPreferredLanguage(userId, preferredLanguage) {
      const { count } = await prisma.user.updateMany({
        where: { id: userId },
        data: { preferredLanguage },
      });
      return count > 0;
    },
  };
}
