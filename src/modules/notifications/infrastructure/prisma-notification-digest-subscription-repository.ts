import type { PrismaClient } from '@prisma/client';
import type {
  NotificationDigestSubscription,
  NotificationDigestSubscriptionRepository,
} from '../domain/index.js';

export function createPrismaNotificationDigestSubscriptionRepository(
  prisma: PrismaClient,
): NotificationDigestSubscriptionRepository {
  return {
    async isEnabled(userId) {
      const record = await prisma.notificationDigestSubscription.findUnique({
        where: { userId },
        select: { enabled: true },
      });
      return record?.enabled === true;
    },

    async setEnabled(userId, enabled): Promise<NotificationDigestSubscription> {
      const record = await prisma.notificationDigestSubscription.upsert({
        where: { userId },
        create: { userId, enabled },
        update: { enabled },
      });
      return { userId: record.userId, enabled: record.enabled, updatedAt: record.updatedAt };
    },
  };
}
