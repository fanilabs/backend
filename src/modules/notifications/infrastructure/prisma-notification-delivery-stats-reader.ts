import type { PrismaClient } from '@prisma/client';
import type { NotificationDeliveryStatsReader } from '../domain/index.js';

export function createPrismaNotificationDeliveryStatsReader(
  prisma: PrismaClient,
): NotificationDeliveryStatsReader {
  return {
    async countByChannelAndStatus() {
      const groups = await prisma.notification.groupBy({
        by: ['channel', 'status'],
        _count: { _all: true },
      });
      return groups.map((group) => ({
        channel: group.channel,
        status: group.status,
        count: group._count._all,
      }));
    },
  };
}
