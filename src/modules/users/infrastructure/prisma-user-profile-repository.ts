import type { PrismaClient } from '@prisma/client';
import type { UserProfileRepository } from '../domain/index.js';

export function createPrismaUserProfileRepository(prisma: PrismaClient): UserProfileRepository {
  return {
    async updateTimezone(userId, timezone) {
      const user = await prisma.user.update({
        where: { id: userId },
        data: { timezone },
        select: {
          id: true,
          email: true,
          role: true,
          emailVerifiedAt: true,
          timezone: true,
          createdAt: true,
        },
      });
      return user;
    },
  };
}
