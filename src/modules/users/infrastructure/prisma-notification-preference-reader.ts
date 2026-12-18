import type { PrismaClient } from '@prisma/client';
import type { NotificationPreferenceReader } from '../domain/index.js';

export function createPrismaNotificationPreferenceReader(
  prisma: PrismaClient,
): NotificationPreferenceReader {
  return {
    async findByUserId(userId) {
      return prisma.notificationPreference.findMany({
        where: { userId },
        select: { userId: true, eventType: true, disabled: true },
        orderBy: { eventType: 'asc' },
      });
    },
  };
}
