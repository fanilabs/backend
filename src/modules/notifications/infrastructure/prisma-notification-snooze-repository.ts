import type { PrismaClient } from '@prisma/client';
import type { NotificationSnoozeRepository } from '../domain/index.js';

export function createPrismaNotificationSnoozeRepository(
  prisma: PrismaClient,
): NotificationSnoozeRepository {
  return {
    async findSnoozedUntil(userId) {
      const record = await prisma.notificationSnooze.findUnique({
        where: { userId },
        select: { snoozedUntil: true },
      });
      return record?.snoozedUntil ?? null;
    },

    async upsert(userId, snoozedUntil) {
      const record = await prisma.notificationSnooze.upsert({
        where: { userId },
        create: { userId, snoozedUntil },
        update: { snoozedUntil },
        select: { snoozedUntil: true },
      });
      return record.snoozedUntil;
    },
  };
}
