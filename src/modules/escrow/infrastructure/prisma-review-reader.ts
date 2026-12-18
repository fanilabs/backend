import type { PrismaClient } from '@prisma/client';
import type { EscrowReviewReader } from '../application/list-missing-settlement-timestamps.js';

export function createPrismaEscrowReviewReader(prisma: PrismaClient): EscrowReviewReader {
  return {
    async listMissingSettlementTimestamps() {
      const rows = await prisma.escrow.findMany({
        where: {
          OR: [
            { status: 'RELEASED', releasedAt: null },
            { status: 'REFUNDED', refundedAt: null },
          ],
        },
        orderBy: { chainDeliveryId: 'asc' },
        select: { chainDeliveryId: true, status: true },
      });
      return rows.map(({ chainDeliveryId, status }) => ({
        chainDeliveryId,
        missingTimestamp: status === 'RELEASED' ? 'releasedAt' : 'refundedAt',
      }));
    },
  };
}
