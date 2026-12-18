import type { PrismaClient } from '@prisma/client';
import type { SettlementReviewReader } from '../application/settlement-review.js';

export function createPrismaSettlementReviewReader(prisma: PrismaClient): SettlementReviewReader {
  return {
    async listMissingSettlementTimestamps({ limit, offset }) {
      const rows = await prisma.escrow.findMany({
        where: {
          OR: [
            { status: 'RELEASED', releasedAt: null },
            { status: 'REFUNDED', refundedAt: null },
          ],
        },
        select: { id: true, chainDeliveryId: true, status: true },
        orderBy: { chainDeliveryId: 'asc' },
        skip: offset,
        take: limit,
      });
      return rows.filter(
        (row): row is typeof row & { status: 'RELEASED' | 'REFUNDED' } =>
          row.status === 'RELEASED' || row.status === 'REFUNDED',
      );
    },
  };
}
