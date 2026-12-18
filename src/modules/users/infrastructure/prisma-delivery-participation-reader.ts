import type { PrismaClient } from '@prisma/client';
import type { DeliveryParticipationReader } from '../domain/index.js';

export function createPrismaDeliveryParticipationReader(
  prisma: PrismaClient,
): DeliveryParticipationReader {
  return {
    async countByRole(addresses) {
      if (addresses.length === 0) {
        return { sender: 0, recipient: 0, driver: 0 };
      }
      // Each role is a separate filter on a single delivery column, so one
      // delivery can match at most once per role no matter how many of the
      // user's wallets appear in `addresses`.
      const [sender, recipient, driver] = await Promise.all([
        prisma.delivery.count({ where: { senderAddress: { in: addresses } } }),
        prisma.delivery.count({ where: { recipientAddress: { in: addresses } } }),
        prisma.delivery.count({ where: { driverAddress: { in: addresses } } }),
      ]);
      return { sender, recipient, driver };
    },
  };
}
