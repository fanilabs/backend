import type { PrismaClient } from '@prisma/client';
import type { EvidenceHashIndex } from '../domain/index.js';

export function createPrismaEvidenceHashIndex(prisma: PrismaClient): EvidenceHashIndex {
  return {
    async findOccurrencesByHash(hash) {
      const rows = await prisma.evidence.findMany({
        where: { hash },
        select: {
          disputeId: true,
          dispute: { select: { chainDeliveryId: true, status: true } },
        },
      });
      return rows.map((row) => ({
        disputeId: row.disputeId,
        chainDeliveryId: row.dispute.chainDeliveryId,
        status: row.dispute.status,
      }));
    },
  };
}
